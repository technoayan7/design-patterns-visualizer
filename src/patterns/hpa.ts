import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

type Traffic = { edge: string; label: string; tone?: Tone; delay?: number; reverse?: boolean };

const PODS = ["p1", "p2", "p3", "p4", "p5"] as const;
const TARGET = 70;

function stage(s: Scene) {
  s.infra("users", 0, 0, { caption: "shoppers", title: "Users", icon: "users", props: [{ key: "traffic", value: "normal" }] });
  s.infra("svc", 0, 0, { caption: "service", title: "shop-api", icon: "split", props: [{ key: "pods", value: "2" }] });
  s.edge("users-svc", "users", "svc", { label: "shop.example.com" });
}

/**
 * Shows `n` pods sharing `load` (in "% of one pod's CPU request"). Pods past `ready` are still
 * starting and take no traffic yet. Creates and removes pod boxes as needed.
 */
function pods(s: Scene, n: number, load: number, opts: { ready?: number; hpa?: boolean; requests?: boolean } = {}) {
  const ready = opts.ready ?? n;
  const cpu = Math.round(load / ready);
  PODS.forEach((id, i) => {
    if (i >= n) {
      if (s.has(id)) s.remove(id);
      return;
    }
    const starting = i >= ready;
    if (!s.has(id)) {
      s.infra(id, 0, 0, { caption: "pod", title: `pod-${i + 1}`, icon: "box", props: [] });
      s.edge(`svc-${id}`, "svc", id);
      if (opts.hpa) s.edge(`hpa-${id}`, "hpa", id);
    }
    s.patchInfra(id, {
      status: starting ? "busy" : cpu > 100 ? "busy" : "up",
      load: starting ? 0.05 : Math.min(1, cpu / 100),
    });
    const cpuText = opts.requests === false ? "? (no request)" : `${cpu}%`;
    s.prop(id, "cpu", starting ? "starting…" : cpuText, starting ? "warning" : cpu > 100 ? "danger" : cpu < 30 ? "neutral" : "success");
  });
  s.prop("svc", "pods", ready === n ? n : `${ready} ready + ${n - ready} starting`);
  return cpu;
}

function spread(n: number, label = "GET /item", tone?: Tone): { packet: Traffic; traffic: Traffic[] } {
  return {
    packet: { edge: "users-svc", label, tone },
    traffic: PODS.slice(0, n).map((id, i) => ({ edge: `svc-${id}`, label, tone, delay: 0.2 + i * 0.15 })),
  };
}

function build(config: PatternConfig): SimStep[] {
  const capped = readBool(config, "capped");
  const noRequests = readBool(config, "noRequests");
  const s = new Scene();
  const show = (replicas: number, cpu: number | string, p95: string, tone: Tone) => {
    const unknown = typeof cpu === "string";
    s.metric("avg CPU", unknown ? cpu : `${cpu}%`, { tone: unknown ? "danger" : cpu > TARGET + 15 ? "danger" : "success", bar: unknown ? 0 : Math.min(1, cpu / 200) });
    s.metric("replicas", `${replicas} / max 5`, { bar: replicas / 5 });
    s.metric("p95 latency", p95, { tone, bar: tone === "success" ? 0.1 : tone === "warning" ? 0.5 : 1 });
  };

  stage(s);
  s.infra("hpa", 0, 0, {
    caption: "horizontal pod autoscaler",
    title: "HPA",
    icon: "gauge",
    props: [
      { key: "target", value: `CPU ${TARGET}%` },
      { key: "min · max", value: "2 · 5" },
      { key: "current", value: noRequests ? "<unknown>" : "55%", tone: noRequests ? "danger" : undefined },
    ],
  });
  pods(s, 2, 110, { hpa: true, requests: !noRequests });
  show(2, noRequests ? "<unknown>" : 55, "120 ms", "success");
  s.mem("formula", "desired = ceil(replicas × cpu / target)", "ref");
  s.step({
    title: "A quiet afternoon: 2 pods",
    narrative: "The shop's API runs on **2 pods**. An autoscaler (HPA) watches them with one goal: keep average CPU near **70%**.",
    insight: "CPU % here means *percent of what each pod requested*, so the request is the yardstick.",
    code: "target",
    active: ["hpa", "p1", "p2"],
    ...spread(2),
  });

  if (noRequests) {
    s.mem("kubectl describe hpa", "missing request for cpu", "error");
    s.step({
      title: "The HPA can't read CPU %",
      narrative: "These pods have **no CPU request** set. 55% *of what?* The HPA can't compute utilisation, so its current value is `<unknown>`.",
      insight: "No requests, no percentages, no autoscaling. A classic, silent misconfiguration.",
      code: "requests",
      active: ["hpa", "p1", "p2"],
      packet: { edge: "hpa-p1", label: "cpu? <unknown>", tone: "danger" },
      traffic: [{ edge: "hpa-p2", label: "cpu? <unknown>", tone: "danger", delay: 0.2 }],
    });
  } else {
    s.step({
      title: "The HPA checks every 15 s",
      narrative: "Every 15 seconds the HPA reads the pods' CPU: **55%** on average. `ceil(2 × 55 / 70) = 2`, so it changes nothing.",
      insight: "It's a control loop: measure, compare with the target, adjust, repeat.",
      code: "check",
      active: ["hpa", "p1", "p2"],
      packet: { edge: "hpa-p1", label: "cpu? 55%" },
      traffic: [{ edge: "hpa-p2", label: "cpu? 55%", delay: 0.2 }],
    });
  }

  s.prop("users", "traffic", "× 3 (sale!)", "warning");
  pods(s, 2, 330, { hpa: true, requests: !noRequests });
  show(2, noRequests ? "<unknown>" : 165, "900 ms", "danger");
  s.prop("hpa", "current", noRequests ? "<unknown>" : "165%", "danger");
  s.step({
    title: "The sale starts: traffic triples",
    narrative: "A flash sale goes live and traffic **triples**. Each pod now burns **165%** of its CPU request, and pages take almost a second.",
    insight: "The pods are doing three times the work they were sized for.",
    code: "spike",
    active: ["users", "svc", "p1", "p2"],
    ...spread(2, "GET /deal", "warning"),
  });

  if (noRequests) {
    s.metric("errors", "6%", { tone: "danger", bar: 0.6 });
    s.step({
      title: "The HPA does nothing",
      narrative: "The HPA still sees `<unknown>`, so it keeps **2 pods**. Requests queue up and some start timing out.",
      insight: "The autoscaler looks healthy on a dashboard, but it's blind.",
      code: "requests",
      active: ["hpa", "p1", "p2"],
      packet: { edge: "hpa-p1", label: "cpu? <unknown>", tone: "danger" },
    });
    s.step({
      title: "Users get timeouts",
      narrative: "Two overloaded pods serve a sale meant for five. Shoppers see spinners and **errors** for the whole sale.",
      insight: "Nobody notices the misconfiguration until the day traffic spikes.",
      code: "spike",
      active: ["users", "p1", "p2"],
      packet: { edge: "users-svc", label: "504 ✗", tone: "danger", reverse: true },
      traffic: [{ edge: "users-svc", label: "504 ✗", tone: "danger", reverse: true, delay: 0.4 }],
    });
    s.mem("kubectl describe hpa", "fix: resources.requests.cpu: 250m", "new");
    s.step({
      title: "Fix: set resources.requests.cpu",
      narrative: "Add `resources.requests.cpu: 250m` to the container. Now *55%* means 55% of 250m, and the HPA can do its maths.",
      insight: "Always set CPU and memory requests: the scheduler and the HPA both depend on them.",
      code: "requests",
      active: ["p1", "p2", "hpa"],
    });
    return s.steps;
  }

  s.mem("desired", "ceil(2 × 165 / 70) = ceil(4.7) = 5", "new");
  s.step({
    title: "desired = ceil(2 × 165 / 70) = 5",
    narrative: "On its next check the HPA does the maths: 2 pods × 165% ÷ 70% target = **4.7**, rounded up to **5 pods**.",
    insight: "The formula scales in proportion to how far you are from the target, in one jump.",
    code: "formula",
    active: ["hpa"],
    packet: { edge: "hpa-p1", label: "cpu? 165%", tone: "danger" },
    traffic: [{ edge: "hpa-p2", label: "cpu? 165%", tone: "danger", delay: 0.2 }],
  });

  pods(s, 5, 330, { ready: 2, hpa: true });
  s.prop("hpa", "current", "165% → scaling", "warning");
  show(5, 165, "900 ms", "danger");
  s.step({
    title: "Scale out to 5 pods",
    narrative: "The HPA sets the Deployment's replicas to **5**. Three new pods start; until their readiness probe passes they take no traffic.",
    insight: "Scaling out takes seconds to a minute: image pull, app start, readiness.",
    code: "scale",
    active: ["hpa", "p3", "p4", "p5"],
    packet: { edge: "hpa-p3", label: "replicas: 5" },
    traffic: [
      { edge: "hpa-p4", label: "replicas: 5", delay: 0.15 },
      { edge: "hpa-p5", label: "replicas: 5", delay: 0.3 },
    ],
  });

  pods(s, 5, 330, { hpa: true });
  s.prop("hpa", "current", "66%", "success");
  show(5, 66, "140 ms", "success");
  s.step({
    title: "Load spreads out: back near 70%",
    narrative: "The same traffic is now shared by 5 pods: **66%** each, and pages are fast again.",
    insight: "The HPA doesn't make code faster; it adds copies until each copy has a normal amount of work.",
    code: "settle",
    active: ["svc", ...PODS],
    ...spread(5),
  });

  if (capped) {
    s.prop("users", "traffic", "× 6 (viral!)", "danger");
    pods(s, 5, 660, { hpa: true });
    s.prop("hpa", "current", "132%", "danger");
    show(5, 132, "1.6 s", "danger");
    s.metric("errors", "3%", { tone: "danger", bar: 0.3 });
    s.step({
      title: "Traffic keeps climbing",
      narrative: "The sale goes viral: traffic doubles again. All 5 pods run at **132%** and latency is back over a second.",
      insight: "There's a ceiling, and we just hit it.",
      code: "spike",
      active: ["users", ...PODS],
      ...spread(5, "GET /deal", "danger"),
    });

    s.mem("desired", "ceil(5 × 132 / 70) = 10 → capped at 5", "error");
    s.step({
      title: "Stuck at maxReplicas: 5",
      narrative: "The formula asks for **10 pods**, but `maxReplicas` is 5, so the HPA stops there. Even with a higher max, new pods need free room on the servers (nodes).",
      insight: "Pods that don't fit stay *Pending* until the **cluster autoscaler** adds nodes, which takes minutes. Set the max with your budget and capacity in mind.",
      code: "max",
      active: ["hpa"],
      packet: { edge: "hpa-p5", label: "max reached", tone: "danger" },
    });
    return s.steps;
  }

  s.prop("users", "traffic", "normal", "success");
  pods(s, 5, 110, { hpa: true });
  s.prop("hpa", "current", "22%", "neutral");
  show(5, 22, "90 ms", "success");
  s.mem("desired", "ceil(5 × 22 / 70) = 2 … but wait", "value");
  s.step({
    title: "The sale ends: wait before scaling in",
    narrative: "Traffic drops and CPU falls to **22%**. The formula says 2 pods, but the HPA waits for a **5-minute stabilisation window** first.",
    insight: "Scaling in too fast makes the count flap up and down if traffic bounces back.",
    code: "window",
    active: ["hpa", ...PODS],
    packet: { edge: "hpa-p1", label: "cpu? 22%" },
  });

  pods(s, 2, 110, { hpa: true });
  s.prop("hpa", "current", "55%", "success");
  show(2, 55, "120 ms", "success");
  s.mem("desired", "2", "new");
  s.step({
    title: "5 minutes later: back to 2 pods",
    narrative: "Traffic stayed low for 5 minutes, so the HPA removes 3 pods. You pay for **2** again until the next rush.",
    insight: "Scale out fast, scale in slowly: quick to help, slow to give capacity back.",
    code: "scalein",
    active: ["hpa", "p1", "p2"],
    ...spread(2),
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  stage(s);
  pods(s, 3, 150);
  s.metric("avg CPU", "50%", { tone: "success", bar: 0.25 }).metric("p95 latency", "110 ms", { tone: "success", bar: 0.1 }).metric("pods paid for", "3, always");
  s.step({
    title: "A fixed number of pods: 3",
    narrative: "Someone picked `replicas: 3` once. On a normal afternoon, 3 pods at **50% CPU** is just right.",
    insight: "A fixed number can only be right for one level of traffic.",
    code: "fixed",
    active: ["svc", "p1", "p2", "p3"],
    ...spread(3),
  });

  s.prop("users", "traffic", "× 3 (sale!)", "warning");
  pods(s, 3, 450);
  s.metric("avg CPU", "150%", { tone: "danger", bar: 0.75 }).metric("p95 latency", "2.4 s", { tone: "danger", bar: 1 }).metric("errors", "8%", { tone: "danger", bar: 0.8 });
  s.step({
    title: "The sale: too few pods",
    narrative: "Traffic triples and the same 3 pods hit **150%**. Pages take seconds and **8%** of requests fail, during your best sales hour.",
    insight: "Peaks are when slowness costs the most.",
    code: "peak",
    active: ["users", "p1", "p2", "p3"],
    ...spread(3, "504 ✗", "danger"),
  });

  pods(s, 5, 450);
  s.metric("avg CPU", "90%", { tone: "warning", bar: 0.45 }).metric("p95 latency", "400 ms", { tone: "warning", bar: 0.3 }).metric("errors", "1%", { tone: "warning", bar: 0.1 });
  s.metric("pods paid for", "5, always", { tone: "warning" });
  s.step({
    title: "Someone scales by hand, late",
    narrative: "20 minutes in, an engineer runs `kubectl scale --replicas=5`. It helps, but the worst part of the sale is already over.",
    insight: "People react in minutes; a controller reacts in seconds.",
    code: "manual",
    active: ["p4", "p5"],
    ...spread(5, "GET /deal", "warning"),
  });

  s.prop("users", "traffic", "3 am: tiny", "neutral");
  pods(s, 5, 30);
  s.metric("avg CPU", "6%", { tone: "neutral", bar: 0.03 }).metric("p95 latency", "80 ms", { tone: "success", bar: 0.05 }).metric("errors", "0", { tone: "success" });
  s.metric("pods paid for", "5, 4 of them idle", { tone: "danger" });
  s.step({
    title: "Night: paying for idle pods",
    narrative: "Nobody scaled back down. At 3 am, 5 pods sit at **6% CPU** and you pay for all of them, every night.",
    insight: "Too few at the peak, too many at night: a fixed count is wrong most of the day.",
    code: "idle",
    active: [...PODS],
    packet: { edge: "users-svc", label: "GET /item" },
  });
  return s.steps;
}

export const hpa: PatternDefinition = {
  id: "hpa",
  name: "Autoscaling (HPA)",
  category: "orchestration",
  tagline: "Add pods when CPU climbs, remove them when it falls",
  intent: "A control loop that keeps average CPU near a target by changing the number of pods.",
  controls: [
    { type: "toggle", key: "capped", label: "Hit maxReplicas", icon: "trending" },
    { type: "toggle", key: "noRequests", label: "No CPU requests set", icon: "unplug" },
  ],
  defaultConfig: { capped: false, noRequests: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 50], [34, 50], [34, 12], [72, 10], [72, 30], [72, 50], [72, 70], [72, 90]],
    edges: [[0, 1], [1, 3], [1, 4], [1, 5], [1, 6], [1, 7], [2, 3]],
  },
  snippets: () => import("./snippets/hpa"),
  anti: {
    title: "A fixed number of pods",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Traffic changes during the day (sales, office hours, nightly lows) and your app is **stateless**.",
      "CPU (or requests per second) rises with load: the HPA needs a metric that tracks how busy pods are.",
      "Set CPU **requests** on every container first, and a sensible `minReplicas` (≥ 2) for availability.",
    ],
    avoidWhen: [
      "The bottleneck is the database or another shared service: more pods just send it more load.",
      "Spikes arrive in seconds (a push notification to millions): scaling takes ~1 minute, so pre-scale before known events.",
      "Stateful systems (databases, Kafka brokers) can't just add copies: they need data to be moved.",
    ],
    related: [
      { id: "loadBalancer", note: "The Service spreads traffic over however many pods the HPA picks." },
      { id: "rollingUpdate", note: "Both change pods through the Deployment; deploys and scaling happen side by side." },
      { id: "selfHealing", note: "Readiness probes decide when a freshly scaled pod starts getting traffic." },
      { id: "rateLimiter", note: "When you hit maxReplicas, rate limiting protects what capacity you have." },
    ],
  },
  interview: {
    pitch:
      "The **Horizontal Pod Autoscaler** is a control loop: every 15 s it reads the pods' average CPU (as a % of their request) and computes `desired = ceil(current × currentCPU / target)`, clamped to min and max replicas. It scales out quickly and scales in only after a **stabilisation window** (5 min by default) to avoid flapping. If the new pods don't fit, the **cluster autoscaler** adds nodes.",
    followUps: [
      {
        level: "beginner",
        q: "What does the autoscaler do, in simple words?",
        a: "It's like a shop that opens more checkouts when the queue gets long. When the pods are too busy, it starts more. When it's quiet again, it removes some, but slowly, in case the crowd comes back.",
      },
      {
        level: "beginner",
        q: "3 pods run at 90% CPU and the target is 60%. How many pods do you get?",
        a: "`ceil(3 × 90 / 60) = ceil(4.5) = 5`. The work is now shared by 5 pods, so each one runs at about 54%.",
      },
      {
        level: "experienced",
        q: "Why does the HPA need resource requests?",
        a: "Utilisation is measured as a percentage of the container's CPU **request**. Without a request there's nothing to divide by, the HPA shows `<unknown>` and never scales.",
      },
      {
        level: "experienced",
        q: "HPA vs VPA vs cluster autoscaler?",
        a: "**HPA** changes the number of pods. **VPA** changes each pod's CPU/memory requests. The **cluster autoscaler** adds or removes nodes when pods can't be scheduled or nodes sit empty. HPA + cluster autoscaler is the usual pair.",
      },
      {
        level: "experienced",
        q: "Can it scale on something other than CPU?",
        a: "Yes: memory, or custom and external metrics like requests per second or Kafka consumer lag (via Prometheus adapter or KEDA). Queue length is often a better signal for workers than CPU.",
      },
      {
        level: "senior",
        q: "How do you handle a sudden spike?",
        a: "Autoscaling reacts in about a minute, so keep headroom (target 60–70%, not 90%), set a higher `minReplicas` before known events, and protect the rest with rate limiting and queues.",
      },
    ],
    tradeoffs: [
      "Lower CPU target = more headroom for spikes, but more pods and a higher bill.",
      "Short scale-in window saves money but can flap; a long one keeps idle pods around.",
      "Scaling only helps if the bottleneck is in the pods, not in the database behind them.",
    ],
    numbers: [
      "Check interval: 15 s · scale-down stabilisation: 300 s",
      "Typical CPU target: 60–80% of the request",
      "New pod ready: seconds to ~1 min · new node: 1–5 min",
    ],
  },
  refactor: [
    {
      title: "Give every pod a CPU request",
      narrative: "Set `resources.requests.cpu` on the container so \"70% CPU\" has a meaning.",
      insight: "Requests are the yardstick for both the scheduler and the autoscaler.",
      code: "requests",
    },
    {
      title: "Add a HorizontalPodAutoscaler",
      narrative: "Point an HPA at the Deployment with a target of 70% average CPU.",
      insight: "A controller now checks the pods every 15 s instead of a person checking a dashboard.",
      code: "target",
      add: ["hpa"],
      wire: ["hpa-p1", "hpa-p2", "hpa-p3"],
    },
    {
      title: "Let it scale between 2 and 5",
      narrative: "`minReplicas: 2` for safety, `maxReplicas: 5` as the budget ceiling.",
      insight: "The formula picks the count; min and max keep it sane.",
      code: "max",
      wire: ["hpa-p4", "hpa-p5"],
    },
    {
      title: "Scale in slowly",
      narrative: "Keep the 5-minute stabilisation window before removing pods.",
      insight: "Quick to add capacity, slow to give it back: no flapping.",
      code: "window",
    },
  ],
};
