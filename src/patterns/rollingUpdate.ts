import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

type Traffic = { edge: string; label: string; tone?: Tone; delay?: number; reverse?: boolean };

/** Pod "slots": a slot keeps its node id while the pod inside is replaced (real pod names change). */
const V1 = ["pod-a", "pod-b", "pod-c"] as const;

function stage(s: Scene, withCtrl: boolean) {
  s.infra("users", 0, 0, { caption: "clients", title: "Users", icon: "users", props: [{ key: "requests", value: "steady" }] });
  s.infra("svc", 0, 0, {
    caption: "service",
    title: "shop-api",
    icon: "split",
    props: [{ key: "endpoints", value: "3 ready pods" }],
  });
  s.edge("users-svc", "users", "svc", { label: "shop.example.com" });
  if (withCtrl) {
    s.infra("ctrl", 0, 0, {
      caption: "deployment controller",
      title: "Deployment",
      icon: "settings",
      props: [
        { key: "desired", value: "3 × v1" },
        { key: "strategy", value: "maxSurge 1 · maxUnavailable 0" },
      ],
    });
  }
  V1.forEach((id, i) => {
    s.infra(id, 0, 0, {
      caption: "pod · v1",
      title: `pod-${i + 1}`,
      icon: "box",
      status: "up",
      load: 0.35,
      props: [
        { key: "image", value: "shop-api:v1" },
        { key: "ready", value: "1/1", tone: "success" },
      ],
    });
    s.edge(`svc-${id}`, "svc", id);
    if (withCtrl) s.edge(`ctrl-${id}`, "ctrl", id);
  });
}

/** Requests through the Service to each listed pod; a pod in `bad` answers with an error. */
function serve(pods: string[], bad: string[] = []): { packet: Traffic; traffic: Traffic[] } {
  const traffic = pods.map((id, i) => {
    const broken = bad.includes(id);
    return { edge: `svc-${id}`, label: broken ? "502 ✗" : "GET /cart", tone: broken ? ("danger" as const) : undefined, delay: 0.2 + i * 0.2 };
  });
  return { packet: { edge: "users-svc", label: "GET /cart" }, traffic };
}

function build(config: PatternConfig): SimStep[] {
  const broken = readBool(config, "broken");
  const noProbe = readBool(config, "noProbe");
  const s = new Scene();
  let names = 3;

  const startPod = (id: string) => {
    names++;
    s.infra(id, 0, 0, {
      caption: "pod · v2",
      title: `pod-${names}`,
      icon: "box",
      status: "busy",
      load: 0.1,
      props: [
        { key: "image", value: "shop-api:v2" },
        { key: "ready", value: noProbe ? "1/1 (no probe)" : "0/1 · starting", tone: "warning" },
      ],
    });
    s.edge(`ctrl-${id}`, "ctrl", id);
  };
  const join = (id: string, healthy = true) => {
    s.edge(`svc-${id}`, "svc", id);
    s.patchInfra(id, { status: healthy ? "up" : "busy", load: 0.35 });
    if (healthy) s.prop(id, "ready", "1/1", "success");
  };
  const retire = (id: string) => {
    s.unedge(`svc-${id}`);
    s.patchInfra(id, { status: "down", load: 0 });
    s.prop(id, "ready", "terminating", "danger");
  };
  const counts = (v1: number, v2: number, errors: string, tone: Tone = "success") => {
    s.metric("serving v1 · v2", `${v1} · ${v2}`, { bar: v2 / 3 });
    s.metric("errors", errors, { tone, bar: tone === "success" ? 0 : errors === "100%" ? 1 : 0.3 });
  };

  stage(s, true);
  s.mem("desired", "3 × v1").mem("actual", "3 × v1 ready");
  s.metric("pods running", "3");
  counts(3, 0, "0");
  s.step({
    title: "3 pods on v1 behind a Service",
    narrative: "The Deployment **shop-api** wants 3 copies (*replicas*). Users call the **Service**, which spreads requests over the pods that are *ready*.",
    insight: "The Service only sends traffic to ready pods. That one rule makes zero-downtime deploys possible.",
    code: "service",
    active: ["users", "svc", ...V1],
    ...serve([...V1]),
  });

  s.prop("ctrl", "desired", "3 × v2", "accent");
  s.mem("desired", "3 × v2", "new");
  s.step({
    title: "You ship v2",
    narrative: "You run `kubectl set image … shop-api:v2`. That only changes the **desired** state; the actual state is still 3 × v1.",
    insight: "Kubernetes is a control loop: it keeps moving *actual* towards *desired*, one safe step at a time.",
    code: "deploy",
    active: ["ctrl"],
  });

  startPod("pod-d");
  s.metric("pods running", "4", { tone: "accent" });
  s.step({
    title: "Surge: start one extra v2 pod",
    narrative: "`maxSurge: 1` allows **one pod more** than 3. Kubernetes starts **pod-4** on v2 and leaves every v1 pod alone.",
    insight: "`maxUnavailable: 0` means no old pod stops until a new one can take its place.",
    code: "surge",
    active: ["ctrl", "pod-d"],
    packet: { edge: "ctrl-pod-d", label: "create v2" },
  });

  if (!noProbe && broken) {
    s.prop("pod-d", "ready", "0/1 · /ready → 500", "danger");
    s.mem("pod-4", "readiness probe failing", "error");
    s.step({
      title: "v2 never becomes ready",
      narrative: "v2 has a bug: `/ready` answers **500**. The probe keeps failing, so pod-4 is **never added** to the Service.",
      insight: "A failing readiness probe hides a pod from users; it doesn't kill it.",
      code: "ready",
      active: ["pod-d"],
      packet: { edge: "ctrl-pod-d", label: "GET /ready ✗", tone: "danger" },
      traffic: [{ edge: "ctrl-pod-d", label: "GET /ready ✗", tone: "danger", delay: 0.5 }],
    });

    s.prop("ctrl", "status", "stalled", "danger");
    s.step({
      title: "The rollout stalls, users are fine",
      narrative: "No v1 pod may stop until a v2 pod is ready, so the rollout **just waits**. Users keep hitting the 3 healthy v1 pods: **zero errors**.",
      insight: "After `progressDeadlineSeconds` (10 min) the rollout is marked failed and your alerts fire, but nothing broke.",
      code: "stall",
      active: ["svc", ...V1],
      ...serve([...V1]),
    });

    s.remove("pod-d");
    s.prop("ctrl", "desired", "3 × v1", "success").prop("ctrl", "status", "rolled back", "success");
    s.mem("desired", "3 × v1", "new").free("pod-4");
    s.metric("pods running", "3");
    s.step({
      title: "kubectl rollout undo",
      narrative: "You run `kubectl rollout undo`. Desired goes back to v1, pod-4 is deleted, and the v1 pods never noticed.",
      insight: "Fix the bug, ship again. A bad release cost you nothing but a failed deploy.",
      code: "undo",
      active: ["ctrl", ...V1],
      ...serve([...V1]),
    });
    return s.steps;
  }

  if (noProbe) {
    join("pod-d", false);
    counts(3, 1, broken ? "25%" : "4%", "danger");
    s.mem("pod-4", broken ? "broken, but nobody checks" : "still loading, already in the Service", "error");
    s.step({
      title: broken ? "No probe: broken v2 gets traffic" : "No probe: traffic arrives too early",
      narrative: broken
        ? "Without a readiness probe, a pod counts as ready as soon as its container **starts**. pod-4 joins the Service, and every request it gets **fails**."
        : "Without a readiness probe, a pod counts as ready as soon as its container **starts**. pod-4 joins the Service while the app is still loading, so some users get **502**.",
      insight: "Process started ≠ app ready. Only a probe can tell the difference.",
      code: "noprobe",
      active: ["svc", "pod-d"],
      ...serve(["pod-a", "pod-b", "pod-c", "pod-d"], ["pod-d"]),
    });

    retire("pod-a");
    startPod("pod-a");
    join("pod-a", !broken);
    retire("pod-b");
    startPod("pod-b");
    join("pod-b", !broken);
    retire("pod-c");
    if (!broken) s.patchInfra("pod-d", { status: "up" }).prop("pod-d", "ready", "1/1", "success");
    counts(0, 3, broken ? "100%" : "4%", "danger");
    s.metric("pods running", "3");
    s.step({
      title: broken ? "The rollout keeps going" : "Every new pod gets traffic too early",
      narrative: broken
        ? "Kubernetes can't tell v2 is broken, so it keeps swapping: pod-1, pod-2 and pod-3 are all replaced by broken v2 pods."
        : "Each round repeats it: pod-5 and pod-6 receive requests while still loading, and an old pod is stopped too early each time.",
      insight: broken ? "Without probes, a rolling update rolls a bug out to everyone." : "A few % of failed requests on every deploy adds up, and users notice.",
      code: "loop",
      active: ["ctrl", "pod-a", "pod-b", "pod-d"],
      packet: { edge: "ctrl-pod-a", label: "create v2" },
      traffic: [{ edge: "ctrl-pod-b", label: "create v2", delay: 0.4 }],
    });

    s.remove("pod-c");
    s.mem("actual", "3 × v2 ready", "new");
    s.step({
      title: broken ? "The whole site is down" : "Rollout complete, with errors",
      narrative: broken
        ? "All 3 pods run the broken v2. Every request fails: **100% errors**, and the rollout reports success."
        : "All 3 pods run v2, but users saw errors during every swap.",
      insight: broken ? "The readiness probe is what makes a rolling update safe." : "Add a readiness probe and these errors disappear.",
      code: "done",
      active: ["svc", "pod-a", "pod-b", "pod-d"],
      ...serve(["pod-d", "pod-a", "pod-b"], broken ? ["pod-d", "pod-a", "pod-b"] : []),
    });

    if (broken) {
      s.prop("ctrl", "desired", "3 × v1", "success");
      s.mem("desired", "3 × v1", "new").mem("actual", "rolling back…", "value");
      s.step({
        title: "kubectl rollout undo",
        narrative: "You roll back by hand. The site comes back once 3 v1 pods are running again, minutes after the first error.",
        insight: "With a readiness probe this rollout would have stalled at pod-4 instead.",
        code: "undo",
        active: ["ctrl"],
      });
    }
    return s.steps;
  }

  s.prop("pod-d", "ready", "warming up…", "warning");
  s.step({
    title: "Wait for the readiness probe",
    narrative: "The kubelet calls pod-4's `/ready` every 5 s. It says *not yet* while the app loads, then **200** after ~20 s.",
    insight: "Readiness answers one question: can this pod take real traffic *right now*?",
    code: "ready",
    active: ["pod-d"],
    packet: { edge: "ctrl-pod-d", label: "GET /ready …", tone: "warning" },
    traffic: [{ edge: "ctrl-pod-d", label: "GET /ready ✓", tone: "success", delay: 0.6 }],
  });

  join("pod-d");
  retire("pod-a");
  counts(2, 1, "0");
  s.mem("actual", "2 × v1 + 1 × v2 ready");
  s.step({
    title: "pod-4 joins, pod-1 retires",
    narrative: "Only now is pod-4 added to the Service and **pod-1** asked to stop. It leaves the Service first, finishes its requests, then exits.",
    insight: "There were never fewer than 3 ready pods. Users hit a mix of v1 and v2, with **zero errors**.",
    code: "swap",
    active: ["svc", "pod-d", "pod-a"],
    ...serve(["pod-b", "pod-c", "pod-d"]),
  });

  startPod("pod-a");
  join("pod-a");
  retire("pod-b");
  counts(1, 2, "0");
  s.mem("actual", "1 × v1 + 2 × v2 ready");
  s.step({
    title: "Round 2: pod-5 in, pod-2 out",
    narrative: "Same loop again: start **pod-5** on v2, wait until it's ready, add it to the Service, then retire **pod-2**.",
    insight: "Each round is the control loop comparing desired with actual and taking one safe step.",
    code: "loop",
    active: ["ctrl", "pod-a", "pod-b"],
    ...serve(["pod-c", "pod-d", "pod-a"]),
  });

  startPod("pod-b");
  join("pod-b");
  retire("pod-c");
  counts(0, 3, "0");
  s.mem("actual", "3 × v2 ready", "new");
  s.step({
    title: "Round 3: pod-6 in, pod-3 out",
    narrative: "**pod-6** becomes ready and the last v1 pod, **pod-3**, retires. Every user is now on v2.",
    insight: "A 3-pod rollout takes about three probe cycles, not one big jump.",
    code: "loop",
    active: ["ctrl", "pod-b", "pod-c"],
    ...serve(["pod-d", "pod-a", "pod-b"]),
  });

  s.remove("pod-c");
  s.metric("pods running", "3");
  s.prop("ctrl", "status", "complete", "success");
  s.step({
    title: "Rollout complete: zero errors",
    narrative: "Actual equals desired: **3 × v2**. The old v1 ReplicaSet is kept at 0 pods so a rollback takes seconds.",
    insight: "Users never saw a 502. That's what maxSurge, maxUnavailable and a readiness probe buy you.",
    code: "done",
    active: ["svc", "pod-a", "pod-b", "pod-d"],
    ...serve(["pod-d", "pod-a", "pod-b"]),
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  stage(s, false);
  s.metric("errors", "0", { tone: "success" }).metric("downtime", "0 s", { tone: "success" });
  s.step({
    title: "strategy: Recreate",
    narrative: "Same 3 pods on v1, but the Deployment uses `strategy: Recreate`: stop everything, then start the new version.",
    insight: "Simple, and fine for a dev cluster. In production it means a gap.",
    code: "recreate",
    active: ["svc", ...V1],
    ...serve([...V1]),
  });

  for (const id of V1) {
    s.unedge(`svc-${id}`);
    s.patchInfra(id, { status: "down", load: 0 }).prop(id, "ready", "terminating", "danger");
  }
  s.prop("svc", "endpoints", "none", "danger");
  s.step({
    title: "All v1 pods stop at once",
    narrative: "You ship v2 and Kubernetes stops **all three** v1 pods together. The Service has nothing left to send traffic to.",
    insight: "There is no overlap between old and new, by design.",
    code: "kill",
    active: [...V1],
  });

  s.metric("errors", "100%", { tone: "danger", bar: 1 }).metric("downtime", "20 s…", { tone: "danger", bar: 0.5 });
  s.step({
    title: "The site is down",
    narrative: "Every request now gets **503**. Shoppers see an error page while the new pods are still being created.",
    insight: "Every deploy is a small outage, so teams start deploying less often.",
    code: "down",
    active: ["users", "svc"],
    packet: { edge: "users-svc", label: "503 ✗", tone: "danger", reverse: true },
  });

  V1.forEach((id, i) => {
    s.infra(id, 0, 0, {
      caption: "pod · v2",
      title: `pod-${i + 4}`,
      icon: "box",
      status: "busy",
      load: 0.1,
      props: [
        { key: "image", value: "shop-api:v2" },
        { key: "ready", value: "0/1 · starting", tone: "warning" },
      ],
    });
  });
  s.step({
    title: "v2 pods start up",
    narrative: "Three v2 pods are created. They need to pull the image and load the app before they can answer.",
    insight: "The outage lasts as long as your slowest startup.",
    code: "start",
    active: [...V1],
  });

  for (const id of V1) {
    s.edge(`svc-${id}`, "svc", id);
    s.patchInfra(id, { status: "up", load: 0.35 }).prop(id, "ready", "1/1", "success");
  }
  s.prop("svc", "endpoints", "3 ready pods", "success");
  s.metric("errors", "0", { tone: "success" }).metric("downtime", "40 s", { tone: "danger", bar: 1 });
  s.step({
    title: "Back after 40 s of downtime",
    narrative: "The site works again on v2, after **40 seconds** of errors. If v2 were broken, it would simply stay down.",
    insight: "Recreate trades availability for simplicity. Use it only when two versions must never run together.",
    code: "up",
    active: ["svc", ...V1],
    ...serve([...V1]),
  });
  return s.steps;
}

export const rollingUpdate: PatternDefinition = {
  id: "rollingUpdate",
  name: "Rolling Updates",
  category: "orchestration",
  tagline: "Replace pods one by one, never dropping below capacity",
  intent: "Ship a new version by starting one new pod, waiting until it's ready, then stopping one old pod, until all are replaced.",
  controls: [
    { type: "toggle", key: "broken", label: "v2 is broken", icon: "flame" },
    { type: "toggle", key: "noProbe", label: "No readiness probe", icon: "unplug" },
  ],
  defaultConfig: { broken: false, noProbe: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 50], [34, 50], [34, 12], [72, 14], [72, 38], [72, 62], [72, 86]],
    edges: [[0, 1], [1, 3], [1, 4], [1, 5], [2, 6]],
  },
  snippets: () => import("./snippets/rollingUpdate"),
  anti: {
    title: "Stop everything, then start v2",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "The default for stateless web apps and APIs: ship many times a day **without downtime**.",
      "Always pair it with a **readiness probe**, or Kubernetes can't tell when a new pod is really ready.",
      "Use `maxUnavailable: 0` with `maxSurge: 1` when capacity matters; raise `maxSurge` for faster rollouts.",
    ],
    avoidWhen: [
      "v1 and v2 can't run side by side (incompatible database change, different message format): make the change backward compatible first, or use `Recreate`.",
      "You want to test v2 on a small slice of users first: use a **canary** or blue-green deploy (Argo Rollouts, a service mesh).",
      "No spare capacity in the cluster for even one extra pod: use `maxSurge: 0, maxUnavailable: 1` instead.",
    ],
    related: [
      { id: "k8sBasics", note: "Pods, Deployments and Services: the pieces a rolling update moves around." },
      { id: "selfHealing", note: "The same readiness probe also pulls a sick pod out of the Service later." },
      { id: "loadBalancer", note: "The Service is a load balancer that only uses ready pods, like health checks." },
      { id: "circuitBreaker", note: "Both stop sending traffic to something that isn't healthy." },
    ],
  },
  interview: {
    pitch:
      "A Deployment's default strategy is a **rolling update**: it starts new pods and stops old ones gradually, so the app stays up. `maxSurge` says how many extra pods it may add, `maxUnavailable` how many it may take away. A new pod only gets traffic once its **readiness probe** passes, so a broken version stalls the rollout instead of taking the site down, and `kubectl rollout undo` brings the previous version back.",
    followUps: [
      {
        level: "beginner",
        q: "What happens to users during a rolling update?",
        a: "Nothing they should notice. New pods start first and get traffic only when they say they're **ready**. Old pods are stopped a few at a time, so there are always enough pods to answer.",
      },
      {
        level: "experienced",
        q: "What do maxSurge and maxUnavailable do?",
        a: "With 3 replicas, `maxSurge: 1` allows up to 4 pods during the rollout, `maxUnavailable: 0` never lets ready pods drop below 3. Defaults are 25% / 25%. Higher surge = faster but needs more spare capacity.",
      },
      {
        level: "experienced",
        q: "How is this different from blue-green and canary?",
        a: "Rolling replaces pods gradually in place. **Blue-green** runs a full second copy and switches all traffic at once (instant rollback, double cost). **Canary** sends a small % of traffic to v2 and watches metrics before going further.",
      },
      {
        level: "experienced",
        q: "How does a rollback work?",
        a: "Each version is a ReplicaSet; old ones are kept at 0 replicas (`revisionHistoryLimit`). `kubectl rollout undo` scales the previous ReplicaSet back up with the same rolling process.",
      },
      {
        level: "experienced",
        q: "How do you avoid dropping requests when an old pod stops?",
        a: "Kubernetes removes it from the Service and sends SIGTERM; the app should stop accepting new work and finish in-flight requests within `terminationGracePeriodSeconds` (30 s). A short `preStop` sleep helps load balancers catch up.",
      },
      {
        level: "senior",
        q: "The new version needs a renamed database column. How do you release it with no downtime?",
        a: "Old and new pods run **at the same time**, so both must work with the database. Do it in steps (**expand and contract**). First add the new column. Then release code that writes both columns, and copy the old data over. Then release code that reads the new one. Drop the old column only when nothing uses it. Each step can be rolled back on its own.",
      },
    ],
    tradeoffs: [
      "Zero downtime, but two versions run at the same time: APIs and database schemas must stay backward compatible.",
      "Higher `maxSurge` rolls out faster but needs spare CPU and memory in the cluster.",
      "A rolling update spots crashes and failed probes, not wrong answers. Canaries with metrics catch subtler bugs.",
    ],
    numbers: [
      "Defaults: maxSurge 25%, maxUnavailable 25%, progressDeadlineSeconds 600",
      "Readiness probe: typically every 5–10 s, failureThreshold 3",
      "terminationGracePeriodSeconds: 30 s by default",
    ],
  },
  refactor: [
    {
      title: "Switch to RollingUpdate",
      narrative: "Let the Deployment controller replace pods gradually instead of stopping them all.",
      insight: "The controller now compares desired with actual and changes one pod at a time.",
      code: "strategy",
      add: ["ctrl"],
      wire: ["ctrl-pod-a", "ctrl-pod-b", "ctrl-pod-c"],
    },
    {
      title: "Allow one extra pod (maxSurge 1)",
      narrative: "During a rollout the Deployment may run a 4th pod, so the new version can start next to the old one.",
      insight: "A little spare room is what makes zero downtime possible.",
      code: "surge",
      add: ["pod-d"],
      wire: ["ctrl-pod-d"],
    },
    {
      title: "Add a readiness probe",
      narrative: "A new pod joins the Service only after `/ready` answers 200.",
      insight: "Users never reach a pod that's still starting, or a broken one.",
      code: "ready",
      wire: ["svc-pod-d"],
    },
    {
      title: "Never drop below 3 (maxUnavailable 0)",
      narrative: "An old pod stops only after its replacement is ready.",
      insight: "Capacity stays at 100% for the whole rollout.",
      code: "swap",
    },
  ],
};
