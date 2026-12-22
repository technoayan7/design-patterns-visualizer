import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

type Traffic = { edge: string; label: string; tone?: Tone; delay?: number; reverse?: boolean };

const SCENARIOS = ["stuck", "oom", "crash"] as const;
type Scenario = (typeof SCENARIOS)[number];
const WEB = ["web-1", "web-2"] as const;

function stage(s: Scene, withKubelet: boolean) {
  s.infra("users", 0, 0, { caption: "clients", title: "Users", icon: "users", props: [] });
  s.infra("svc", 0, 0, { caption: "service", title: "shop-api", icon: "split", props: [{ key: "endpoints", value: "web-1, web-2" }] });
  s.edge("users-svc", "users", "svc", { label: "shop.example.com" });
  if (withKubelet) {
    s.infra("kubelet", 0, 0, {
      caption: "node agent",
      title: "kubelet",
      icon: "activity",
      props: [
        { key: "liveness", value: "/healthz every 10 s" },
        { key: "readiness", value: "/ready every 5 s" },
      ],
    });
  }
  for (const id of WEB) {
    s.infra(id, 0, 0, {
      caption: "pod · shop-api",
      title: id,
      icon: "box",
      status: "up",
      load: 0.3,
      props: [
        { key: "STATUS", value: "Running", tone: "success" },
        { key: "READY", value: "1/1", tone: "success" },
        { key: "RESTARTS", value: "0" },
        { key: "memory", value: withKubelet ? "150Mi / 512Mi" : "150Mi / no limit" },
      ],
    });
    s.edge(`svc-${id}`, "svc", id);
    if (withKubelet) s.edge(`kubelet-${id}`, "kubelet", id);
  }
  s.infra("reports", 0, 0, {
    caption: "another app, same node",
    title: "reports",
    icon: "chart",
    status: "up",
    load: 0.3,
    props: [{ key: "STATUS", value: "Running", tone: "success" }],
  });
  s.group("node-1", { title: "node-1 (one server)", members: withKubelet ? ["kubelet", ...WEB, "reports"] : [...WEB, "reports"], icon: "server" });
}

function serve(pods: string[], tone?: Tone, label = "GET /cart"): { packet: Traffic; traffic: Traffic[] } {
  return {
    packet: { edge: "users-svc", label, tone },
    traffic: pods.map((id, i) => ({ edge: `svc-${id}`, label, tone, delay: 0.25 + i * 0.25 })),
  };
}

function build(config: PatternConfig): SimStep[] {
  const scenario: Scenario = readString(config, "scenario", SCENARIOS, "stuck");
  const s = new Scene();
  const health = (ready: number, restarts: number) => {
    s.metric("ready pods", `${ready} / 2`, { tone: ready === 2 ? "success" : "warning", bar: ready / 2 });
    s.metric("restarts", restarts, { tone: restarts === 0 ? "success" : restarts > 2 ? "danger" : "warning" });
    s.metric("user errors", "0", { tone: "success" });
  };
  const leaveService = (id: string) => {
    s.unedge(`svc-${id}`);
    s.prop(id, "READY", "0/1", "danger").prop("svc", "endpoints", WEB.filter((w) => w !== id).join(", "), "warning");
  };
  const joinService = (id: string) => {
    s.edge(`svc-${id}`, "svc", id);
    s.prop(id, "READY", "1/1", "success").prop(id, "STATUS", "Running", "success").prop("svc", "endpoints", "web-1, web-2", "success");
    s.patchInfra(id, { status: "up", load: 0.3 });
  };

  stage(s, true);
  health(2, 0);
  s.mem("web-1", "Running · liveness ✓ · readiness ✓");
  s.step({
    title: "Two pods, watched by the kubelet",
    narrative: "The shop's API runs in **2 pods** on one server (a *node*). The **kubelet**, Kubernetes' agent on that node, keeps an eye on every container.",
    insight: "Kubernetes is a control loop: the desired state is \"2 healthy pods\", and the kubelet keeps checking the actual state.",
    code: "probes",
    active: ["kubelet", ...WEB],
    ...serve([...WEB]),
  });

  s.step({
    title: "Probes: alive? ready?",
    narrative: "Every 10 s the **liveness** probe asks *are you alive?* (`/healthz`). Every 5 s the **readiness** probe asks *can you take traffic?* (`/ready`). Both answer 200.",
    insight: "Two different questions: liveness failing means restart it, readiness failing means stop sending it users.",
    code: "liveness",
    active: ["kubelet", ...WEB],
    packet: { edge: "kubelet-web-1", label: "GET /healthz ✓", tone: "success" },
    traffic: [{ edge: "kubelet-web-2", label: "GET /healthz ✓", tone: "success", delay: 0.2 }],
  });

  if (scenario === "stuck") {
    s.patchInfra("web-1", { status: "busy", load: 0.05 });
    s.mem("web-1", "Running · but deadlocked", "error");
    s.step({
      title: "web-1 deadlocks",
      narrative: "Two threads in web-1 wait for each other forever. The process is still alive, so its status still says **Running**, but it answers nothing.",
      insight: "\"Running\" only means the process exists. It says nothing about whether it works.",
      code: "stuck",
      active: ["web-1"],
      packet: { edge: "users-svc", label: "GET /cart" },
      traffic: [{ edge: "svc-web-1", label: "GET /cart …", tone: "warning", delay: 0.3 }],
    });

    leaveService("web-1");
    health(1, 0);
    s.step({
      title: "Readiness fails: out of the Service",
      narrative: "web-1 stops answering `/ready`, so it's **removed from the Service**. All requests now go to web-2, and users see no errors.",
      insight: "Readiness protects users within seconds, long before anything is restarted.",
      code: "readiness",
      active: ["kubelet", "svc", "web-2"],
      packet: { edge: "kubelet-web-1", label: "GET /ready ✗", tone: "danger" },
      traffic: serve(["web-2"]).traffic,
    });

    s.prop("web-1", "liveness", "3 / 3 failed", "danger");
    s.step({
      title: "Liveness fails 3 times in a row",
      narrative: "`/healthz` times out at 0 s, 10 s and 20 s. That's `failureThreshold: 3`, so the kubelet gives up on this container.",
      insight: "A threshold avoids restarting on one slow answer.",
      code: "threshold",
      active: ["kubelet", "web-1"],
      packet: { edge: "kubelet-web-1", label: "/healthz ✗ 1", tone: "danger" },
      traffic: [
        { edge: "kubelet-web-1", label: "/healthz ✗ 2", tone: "danger", delay: 0.35 },
        { edge: "kubelet-web-1", label: "/healthz ✗ 3", tone: "danger", delay: 0.7 },
      ],
    });
  }

  if (scenario === "oom") {
    s.prop("web-1", "memory", "490Mi / 512Mi", "danger").patchInfra("web-1", { load: 0.96 });
    s.mem("web-1", "memory: 150 → 300 → 490Mi", "error");
    s.step({
      title: "Memory keeps growing",
      narrative: "A bug keeps every request's data in a list that is never cleared. web-1's memory climbs towards its **512Mi limit**.",
      insight: "A memory limit is a promise to the node: this pod never takes more than 512Mi.",
      code: "leak",
      active: ["web-1"],
      ...serve([...WEB]),
    });

    leaveService("web-1");
    s.prop("web-1", "STATUS", "OOMKilled", "danger").prop("web-1", "memory", "> 512Mi · exit 137", "danger");
    s.patchInfra("web-1", { status: "down", load: 0 });
    s.mem("web-1", "OOMKilled · exit code 137", "error");
    health(1, 0);
    s.step({
      title: "Over the limit: OOMKilled",
      narrative: "At 512Mi the kernel kills the container: **OOMKilled**, exit code **137**. It leaves the Service, and **reports** on the same node isn't touched.",
      insight: "The limit turns \"the whole server runs out of memory\" into \"one container restarts\".",
      code: "oom",
      active: ["web-1", "reports"],
      traffic: serve(["web-2"]).traffic,
      packet: { edge: "users-svc", label: "GET /cart" },
    });
  }

  if (scenario === "crash") {
    leaveService("web-1");
    s.prop("web-1", "STATUS", "Error · exit 1", "danger").patchInfra("web-1", { status: "down", load: 0 });
    s.mem("web-1", "KeyError: 'DATABASE_URL'", "error");
    health(1, 0);
    s.step({
      title: "web-1 crashes on startup",
      narrative: "After a config change, web-1 starts, can't find `DATABASE_URL`, and **exits within a second**. It never becomes ready, so users never reach it.",
      insight: "Restarting is the kubelet's first answer to any container that exits.",
      code: "crash",
      active: ["web-1"],
      ...serve(["web-2"]),
    });

    s.prop("web-1", "RESTARTS", "1", "warning");
    health(1, 1);
    s.step({
      title: "Restart after 10 s… crash again",
      narrative: "The kubelet waits **10 s** and starts it again. Same missing variable, same crash.",
      insight: "Restarts fix temporary problems. A config bug isn't temporary.",
      code: "backoff",
      active: ["kubelet", "web-1"],
      packet: { edge: "kubelet-web-1", label: "restart (10 s)", tone: "warning" },
    });

    s.prop("web-1", "STATUS", "CrashLoopBackOff", "danger").prop("web-1", "RESTARTS", "4", "danger");
    s.mem("next restart in", "10 s → 20 s → 40 s → 80 s → 160 s → 5 min (max)", "value");
    health(1, 4);
    s.step({
      title: "CrashLoopBackOff: 20 s, 40 s, 80 s…",
      narrative: "Each crash **doubles the wait** before the next try, up to 5 minutes. `kubectl get pods` shows **CrashLoopBackOff**.",
      insight: "Back-off stops a broken container from burning CPU in a tight restart loop.",
      code: "backoff",
      active: ["kubelet", "web-1"],
      packet: { edge: "kubelet-web-1", label: "restart (80 s)", tone: "danger" },
    });

    s.mem("kubectl logs web-1 --previous", "KeyError: 'DATABASE_URL'", "new");
    s.step({
      title: "Read the logs of the crashed run",
      narrative: "The current container has barely started, so you ask for the **previous** one: `kubectl logs web-1 --previous` shows the missing variable. Fix the config and the next restart sticks.",
      insight: "CrashLoopBackOff is a symptom; the cause is almost always in `--previous` logs or `kubectl describe pod`.",
      code: "logs",
      active: ["web-1", "web-2"],
      ...serve(["web-2"]),
    });
    return s.steps;
  }

  s.prop("web-1", "RESTARTS", "1", "warning").prop("web-1", "STATUS", "Running", "success").prop("web-1", "READY", "0/1 · starting", "warning");
  if (scenario === "oom") s.prop("web-1", "memory", "120Mi / 512Mi", "success");
  else s.prop("web-1", "liveness", "0 / 3 failed", "success");
  s.patchInfra("web-1", { status: "busy", load: 0.1 });
  s.mem("web-1", "fresh container, same pod", "new");
  health(1, 1);
  s.step({
    title: "The kubelet restarts the container",
    narrative:
      scenario === "oom"
        ? "The kubelet starts a **fresh container** in the same pod, with empty memory. RESTARTS goes to **1**."
        : "The kubelet kills the stuck container and starts a **fresh one** in the same pod. RESTARTS goes to **1**.",
    insight: "Restarting is cheap and fixes a surprising number of problems, at 3 am, without waking anyone.",
    code: "restart",
    active: ["kubelet", "web-1"],
    packet: { edge: "kubelet-web-1", label: "restart", tone: "warning" },
  });

  joinService("web-1");
  health(2, 1);
  s.mem("web-1", "Running · liveness ✓ · readiness ✓", "new");
  s.step({
    title: "Ready again: back in the Service",
    narrative: "The new container passes `/ready`, so it rejoins the Service. Users never saw an error.",
    insight:
      scenario === "oom"
        ? "A restart buys time, not a fix: if RESTARTS keeps climbing with OOMKilled, fix the leak or raise the limit."
        : "Probes + restarts turn \"page someone\" into a line in the event log.",
    code: "ready",
    active: ["kubelet", "svc", ...WEB],
    packet: { edge: "kubelet-web-1", label: "GET /ready ✓", tone: "success" },
    traffic: serve([...WEB]).traffic,
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  stage(s, false);
  s.metric("user errors", "0", { tone: "success" }).metric("restarts", "0");
  s.step({
    title: "No probes, no limits",
    narrative: "Same 2 pods, but no liveness probe, no readiness probe and no memory limit. Kubernetes only knows whether each **process exists**.",
    insight: "Without probes, \"Running\" is the only health signal Kubernetes has.",
    code: "noprobes",
    active: [...WEB],
    ...serve([...WEB]),
  });

  s.patchInfra("web-1", { status: "busy", load: 0.05 });
  s.mem("web-1", "Running · deadlocked", "error");
  s.metric("user errors", "50%", { tone: "danger", bar: 0.5 });
  s.step({
    title: "web-1 deadlocks, still Running",
    narrative: "web-1 deadlocks. Its status stays **Running** and it stays in the Service, so **half of all requests** hang until they time out.",
    insight: "Nothing is checking whether the app answers.",
    code: "stuck",
    active: ["svc", "web-1"],
    packet: { edge: "users-svc", label: "GET /cart" },
    traffic: [
      { edge: "svc-web-1", label: "timeout ✗", tone: "danger", delay: 0.3 },
      { edge: "svc-web-2", label: "200", tone: "success", delay: 0.5 },
    ],
  });

  s.prop("web-1", "RESTARTS", "0", "danger");
  s.step({
    title: "Nobody restarts it",
    narrative: "Hours later web-1 still says **Running, 0 restarts**. It keeps getting traffic until a human notices and deletes the pod.",
    insight: "A deadlock without a liveness probe lasts forever.",
    code: "forever",
    active: ["web-1"],
    packet: { edge: "svc-web-1", label: "timeout ✗", tone: "danger" },
  });

  s.prop("web-2", "memory", "6.8Gi / no limit", "danger").patchInfra("web-2", { load: 1, status: "busy" });
  s.mem("node-1 memory", "7.6 of 8 GiB used", "error");
  s.step({
    title: "web-2 leaks memory, with no limit",
    narrative: "Meanwhile web-2 has a memory leak. With **no limit**, it grows to 6.8 GiB and eats the memory of the whole server.",
    insight: "Without limits, one bad app is everybody's problem.",
    code: "leak",
    active: ["web-2"],
  });

  s.patchInfra("web-2", { status: "down", load: 0 }).patchInfra("reports", { status: "down", load: 0 });
  s.prop("web-2", "STATUS", "killed by node", "danger").prop("reports", "STATUS", "killed by node", "danger");
  s.metric("user errors", "100%", { tone: "danger", bar: 1 });
  s.mem("node-1", "out of memory: kernel kills processes", "error");
  s.step({
    title: "The whole node runs out of memory",
    narrative: "The server runs out of memory and the kernel starts killing processes, including **reports**, which did nothing wrong. The shop is fully down.",
    insight: "Probes and limits keep one sick container from becoming an outage.",
    code: "node",
    active: ["web-2", "reports"],
    packet: { edge: "users-svc", label: "503 ✗", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const selfHealing: PatternDefinition = {
  id: "selfHealing",
  name: "Self-Healing: Probes & Restarts",
  category: "orchestration",
  tagline: "Restart what's stuck, hide what isn't ready",
  intent: "Probes tell Kubernetes when a container is stuck or not ready; it restarts or hides it, with back-off, so users don't notice.",
  controls: [
    {
      type: "select",
      key: "scenario",
      label: "What goes wrong",
      options: [
        { value: "stuck", label: "Stuck app (liveness)", icon: "timer" },
        { value: "oom", label: "Memory leak (OOMKilled)", icon: "memory" },
        { value: "crash", label: "Crashes on startup (CrashLoopBackOff)", icon: "flame" },
      ],
    },
  ],
  defaultConfig: { scenario: "stuck" },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 40], [32, 40], [55, 75], [80, 20], [80, 50], [80, 82]],
    edges: [[0, 1], [1, 3], [1, 4], [2, 3], [2, 4]],
  },
  snippets: () => import("./snippets/selfHealing"),
  anti: {
    title: "No probes, no limits",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Every long-running container: a **readiness** probe so traffic only goes to pods that can answer.",
      "A **liveness** probe when the app can get stuck (deadlocks, exhausted thread pools) without crashing.",
      "Always set a **memory limit** (and requests) so one leaking pod can't take down its neighbours.",
    ],
    avoidWhen: [
      "Don't make liveness check the database or other services: if the DB is down, restarting every pod makes things worse.",
      "Don't use a short liveness timeout on a slow-starting app: add a `startupProbe` instead, or it will be killed while booting.",
      "Restarts don't fix bugs: a growing RESTARTS count or CrashLoopBackOff needs a human and the logs.",
    ],
    related: [
      { id: "rollingUpdate", note: "Readiness probes are what make rolling updates safe." },
      { id: "circuitBreaker", note: "Readiness is a breaker for one pod: stop sending traffic until it recovers." },
      { id: "retry", note: "Back-off between restarts is the same idea as exponential back-off between retries." },
      { id: "loadBalancer", note: "Health checks in a load balancer play the role of readiness probes." },
    ],
  },
  interview: {
    pitch:
      "Kubernetes heals itself with a control loop on every node: the **kubelet** runs probes on each container. A failing **liveness** probe means *restart it*; a failing **readiness** probe means *take it out of the Service* so users don't hit it. Containers that exceed their memory limit are **OOMKilled** (exit 137) and restarted; containers that keep crashing go into **CrashLoopBackOff**, restarted with a back-off of 10 s doubling up to 5 minutes.",
    followUps: [
      {
        level: "beginner",
        q: "What does Kubernetes do when a container crashes?",
        a: "It starts it again by itself. If it keeps crashing, Kubernetes waits longer before each restart, up to 5 minutes. You see this as **CrashLoopBackOff**.",
      },
      {
        level: "experienced",
        q: "Liveness vs readiness vs startup probe?",
        a: "**Liveness**: is it alive? Fail → restart. **Readiness**: can it take traffic now? Fail → removed from the Service, not restarted. **Startup**: has it finished booting? Until it passes, the other probes are paused, so slow starters aren't killed.",
      },
      {
        level: "experienced",
        q: "A pod is in CrashLoopBackOff. How do you debug it?",
        a: "`kubectl describe pod` for events and the last exit code, then `kubectl logs <pod> --previous` for the crashed run's output. Common causes: missing config or secret, bad command, failing migrations, OOM.",
      },
      {
        level: "experienced",
        q: "What does exit code 137 mean?",
        a: "128 + 9: the process got **SIGKILL**. With reason OOMKilled, it went over its memory limit. Raise the limit only after checking for a leak.",
      },
      {
        level: "senior",
        q: "Should the liveness probe check the database?",
        a: "No. If the database is down, every pod fails liveness and restarts, which doesn't help and adds load. Liveness checks only the process itself; dependencies belong in readiness, if anywhere.",
      },
    ],
    tradeoffs: [
      "Aggressive probes notice problems fast but can restart healthy pods that are just slow under load.",
      "Tight memory limits protect neighbours but cause OOMKills on legitimate spikes; leave headroom.",
      "Restarting hides bugs: alert on restart counts so the real problem gets fixed.",
    ],
    numbers: [
      "Probe defaults: periodSeconds 10, timeoutSeconds 1, failureThreshold 3",
      "CrashLoopBackOff: 10 s, 20 s, 40 s … capped at 5 min",
      "Exit code 137 = SIGKILL (OOMKilled) · 143 = SIGTERM",
    ],
  },
  refactor: [
    {
      title: "Add a liveness probe",
      narrative: "The kubelet calls `/healthz` every 10 s and restarts the container after 3 failures.",
      insight: "A stuck app is now restarted within ~30 s instead of never.",
      code: "liveness",
      add: ["kubelet", "node-1"],
      wire: ["kubelet-web-1", "kubelet-web-2"],
    },
    {
      title: "Add a readiness probe",
      narrative: "A pod that can't answer `/ready` is taken out of the Service until it can.",
      insight: "Users stop hitting a sick pod within seconds.",
      code: "readiness",
    },
    {
      title: "Set a memory limit",
      narrative: "`resources.limits.memory: 512Mi` on the container.",
      insight: "A leak now kills one container, not the whole node.",
      code: "limit",
    },
    {
      title: "Restart with back-off",
      narrative: "`restartPolicy: Always`, with waits that double between crashes, up to 5 minutes.",
      insight: "Temporary problems heal themselves; permanent ones don't burn the node.",
      code: "backoff",
    },
  ],
};
