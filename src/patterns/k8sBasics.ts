import { Scene, readBool } from "./scene";
import type { Packet, PatternConfig, PatternDefinition, SimStep } from "./types";

type PacketInput = Omit<Packet, "edgeId" | "tone"> & { edge: string; tone?: Packet["tone"] };
type NodeId = "node1" | "node2";

const DESIRED = 3;
const NODE_NAME: Record<NodeId, string> = { node1: "node-1", node2: "node-2" };

function build(config: PatternConfig): SimStep[] {
  const deletePod = readBool(config, "deletePod");
  const nodeDies = readBool(config, "nodeDies");
  const s = new Scene();

  // Same rules as the code listings: pods are numbered in creation order and the
  // scheduler picks the alive node with the fewest pods (ties go to node-1).
  const placed = new Map<string, NodeId>();
  const ready = new Set<string>();
  const dead = new Set<NodeId>();
  let created = 0;
  let served = 0;
  const ipOf = new Map<string, string>();

  const podsOn = (n: NodeId) => [...placed].filter(([, node]) => node === n).map(([id]) => id);
  const syncNodes = () => {
    s.groupMembers("node1", podsOn("node1")).groupMembers("node2", podsOn("node2"));
  };
  const showCount = () => {
    const n = ready.size;
    s.prop("deploy", "running", n, n === DESIRED ? "success" : "danger");
    s.metric("pods ready", `${n} / ${DESIRED}`, { tone: n === DESIRED ? "success" : n === 0 ? "neutral" : "danger", bar: n / DESIRED });
  };
  const showEndpoints = () => {
    if (!s.has("svc")) return;
    const ips = [...ready].map((id) => ipOf.get(id));
    s.prop("svc", "endpoints", ips.length ? ips.join(", ") : "none", ips.length === DESIRED ? "accent" : "warning");
  };

  const schedule = (): string => {
    const alive = (["node1", "node2"] as NodeId[]).filter((n) => !dead.has(n));
    const node = alive.reduce((best, n) => (podsOn(n).length < podsOn(best).length ? n : best));
    created += 1;
    const id = `p${created}`;
    ipOf.set(id, `10.1.${node === "node1" ? 1 : 2}.${10 + created}`);
    placed.set(id, node);
    s.infra(id, 0, 0, { caption: `pod · ${NODE_NAME[node]}`, title: `shop-api-${created}`, icon: "box", status: "busy", props: [{ key: "ip", value: "starting…" }], load: 0.3 });
    s.edge(`deploy-${id}`, "deploy", id, { label: "creates" });
    syncNodes();
    return id;
  };
  const markReady = (ids: string[]) => {
    for (const id of ids) {
      ready.add(id);
      s.patchInfra(id, { status: "up", load: 0.2 }).prop(id, "ip", ipOf.get(id)!, "accent");
      if (s.has("svc")) s.edge(`svc-${id}`, "svc", id);
    }
    showCount();
    showEndpoints();
  };
  const kill = (ids: string[]) => {
    for (const id of ids) {
      ready.delete(id);
      s.patchInfra(id, { status: "down", tone: "danger", load: 0 }).prop(id, "ip", "gone", "danger");
      s.unedge(`svc-${id}`);
    }
    showCount();
    showEndpoints();
  };
  const forget = (ids: string[]) => {
    for (const id of ids) {
      s.remove(id);
      placed.delete(id);
    }
    syncNodes();
  };
  /** Round robin over ready pods, like the listings. */
  const requests = (n: number): PacketInput[] => {
    const pods = [...ready];
    return Array.from({ length: n }, (_, i) => {
      const pod = pods[served++ % pods.length];
      return [
        { edge: "user-svc", label: "GET /cart", delay: i * 0.25 },
        { edge: `svc-${pod}`, label: `→ shop-api-${pod.slice(1)}`, delay: Math.min(1, i * 0.25 + 0.4) },
      ];
    }).flat();
  };

  s.infra("deploy", 0, 0, {
    caption: "deployment",
    title: "shop-api",
    icon: "layers",
    props: [
      { key: "replicas", value: `${DESIRED} (desired)` },
      { key: "running", value: "0" },
    ],
  });
  s.group("node1", { title: "node-1", members: [], icon: "server" });
  s.group("node2", { title: "node-2", members: [], icon: "server" });
  s.group("cluster", { title: "kubernetes cluster", members: ["deploy", "node1", "node2"], icon: "network" });
  s.metric("pods ready", `0 / ${DESIRED}`, { tone: "neutral", bar: 0 });
  s.mem("desired", `${DESIRED} pods`, "value");
  s.step({
    title: "kubectl apply: say what you want",
    narrative: "You don't start containers yourself. You send Kubernetes a **Deployment**: *\"run 3 copies of shop-api:1\"*. It's saved as the **desired state**.",
    insight: "You describe the result, not the steps. Kubernetes works out the steps.",
    code: "apply",
    active: ["deploy"],
  });

  s.prop("deploy", "running", "0", "danger").mem("actual", "0 pods", "error");
  s.step({
    title: "Desired 3, running 0",
    narrative: "A **controller** loops forever, comparing what you want with what is running. Right now that's **3 wanted, 0 running**, so it needs 3 new pods.",
    insight: "This compare-and-fix loop (reconcile) is the heart of everything in Kubernetes.",
    code: "reconcile",
    active: ["deploy"],
  });

  const first = [schedule(), schedule(), schedule()];
  s.step({
    title: "The scheduler places 3 pods on the nodes",
    narrative: "A **pod** is one running copy of your container. The **scheduler** puts each new pod on the least busy node: node-1, node-2, node-1.",
    insight: "You never pick servers by hand; any healthy node will do.",
    code: "schedule",
    active: ["deploy", ...first],
    traffic: first.map((id, i) => ({ edge: `deploy-${id}`, label: "create", delay: i * 0.2 })),
  });

  markReady(first);
  s.mem("actual", `${ready.size} pods`, "value");
  s.step({
    title: "Pods start, each with its own IP",
    narrative: "Each pod pulls the image, starts, and gets its **own IP address**. Desired and running match: **3 / 3**.",
    insight: "Pod IPs are temporary: a replaced pod comes back with a different one.",
    code: "pod-ip",
    active: first,
  });

  s.infra("svc", 0, 0, { caption: "service · ClusterIP", title: "shop-api", icon: "split", props: [{ key: "ip", value: "10.96.0.10" }] });
  s.groupMembers("cluster", ["deploy", "svc", "node1", "node2"]);
  for (const id of ready) s.edge(`svc-${id}`, "svc", id);
  showEndpoints();
  s.step({
    title: "A Service gives them one stable name",
    narrative: "A **Service** has a fixed name and IP (`shop-api`, 10.96.0.10). It finds pods by their label `app: shop-api` and keeps their current IPs as **endpoints**.",
    insight: "Callers talk to the Service, so they never need to know a pod IP.",
    code: "service",
    active: ["svc", ...ready],
  });

  s.infra("user", 0, 0, { caption: "client", title: "shopper", icon: "users", props: [{ key: "calls", value: "http://shop-api" }] });
  s.edge("user-svc", "user", "svc", { label: "GET /cart" });
  s.metric("requests", 3);
  s.step({
    title: "Requests spread across the pods",
    narrative: "A request goes **shopper → Service → one pod**. The Service spreads requests over all ready pods, so each one gets a share.",
    insight: "Add more replicas and the same Service spreads the load wider.",
    code: "balance",
    active: ["user", "svc", ...ready],
    traffic: requests(3),
  });

  if (deletePod) {
    kill(["p2"]);
    s.mem("actual", `${ready.size} pods`, "error");
    s.step({
      title: "kubectl delete pod shop-api-2",
      narrative: "A pod disappears: you deleted it, it crashed, or its node was drained. The Service drops its IP right away, so no request goes there.",
      insight: "Pods are disposable. Never rely on one particular pod staying alive.",
      code: "delete",
      active: ["p2", "svc"],
    });

    forget(["p2"]);
    const fresh = schedule();
    s.step({
      title: "Running 2 ≠ desired 3: make a new pod",
      narrative: "The controller's next loop sees **2 running, 3 wanted** and creates a replacement. The scheduler picks the least busy node: **node-2**, now empty.",
      insight: "Nobody was paged. The loop fixed it in seconds.",
      code: "reconcile",
      active: ["deploy", fresh],
      packet: { edge: `deploy-${fresh}`, label: "create", tone: "success" },
    });

    markReady([fresh]);
    s.mem("actual", `${ready.size} pods`, "value");
    s.step({
      title: "The Service updates its endpoints",
      narrative: `The new pod has a **new IP** (${ipOf.get(fresh)}). The Service adds it to its endpoints, and the shopper still just calls \`shop-api\`.`,
      insight: "Stable name in front, disposable pods behind: that's the core Kubernetes idea.",
      code: "endpoints",
      active: ["svc", fresh],
      traffic: requests(3),
    });
  }

  if (nodeDies) {
    dead.add("node1");
    const lost = podsOn("node1");
    s.group("node1", { title: "node-1 · NotReady", members: lost, icon: "server", tone: "danger" });
    kill(lost);
    s.mem("actual", `${ready.size} pods`, "error");
    s.step({
      title: "node-1 dies",
      narrative: `The server **node-1** loses power. Its pods (${lost.map((id) => `shop-api-${id.slice(1)}`).join(", ")}) are gone, and the Service stops sending traffic to them.`,
      insight: "Kubernetes notices a node is down when it stops sending heartbeats.",
      code: "node-down",
      active: lost,
    });

    forget(lost);
    const fresh = lost.map(() => schedule());
    s.step({
      title: "Reschedule onto the surviving node",
      narrative: `Running is below 3, so the controller creates ${fresh.length === 1 ? "a replacement" : `${fresh.length} replacements`}. The scheduler only uses healthy nodes, so they land on **node-2**.`,
      insight: "Keep spare room on each node, or the replacements have nowhere to go.",
      code: "reconcile",
      active: ["deploy", ...fresh],
      traffic: fresh.map((id, i) => ({ edge: `deploy-${id}`, label: "create", tone: "success", delay: i * 0.2 })),
    });

    markReady(fresh);
    s.mem("actual", `${ready.size} pods`, "value");
    s.step({
      title: "Back to 3 / 3, same Service",
      narrative: "The new pods start with new IPs, the Service updates its endpoints, and the shopper never noticed the dead server.",
      insight: "Run replicas on several nodes so one dead server never takes the whole app down.",
      code: "endpoints",
      active: ["svc", ...fresh],
      traffic: requests(3),
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  const ips: Record<string, string> = { p1: "10.0.0.5", p2: "10.0.0.6", p3: "10.0.0.7" };
  s.infra("dev", 0, 0, { caption: "ssh", title: "You", icon: "code", props: [{ key: "on call", value: "asleep" }] });
  s.group("node1", { title: "server prod-1", members: ["p1", "p3"], icon: "server" });
  s.group("node2", { title: "server prod-2", members: ["p2"], icon: "server" });
  for (const id of ["p1", "p2", "p3"]) {
    s.infra(id, 0, 0, { caption: "container", title: `shop-api (${id === "p2" ? "prod-2" : "prod-1"})`, icon: "box", status: "up", props: [{ key: "ip", value: ips[id] }] });
    s.edge(`dev-${id}`, "dev", id, { label: "docker run", variant: "chaos" });
  }
  s.metric("failed requests", "0");
  s.step({
    title: "SSH in and docker run, three times",
    narrative: "You SSH into each server and type `docker run shop-api:1` yourself, choosing which server gets which copy.",
    insight: "Every step lives in your head or a wiki page, not in the system.",
    code: "ssh",
    active: ["dev", "p1", "p2", "p3"],
    traffic: ["p1", "p2", "p3"].map((id, i) => ({ edge: `dev-${id}`, label: "docker run", delay: i * 0.2 })),
  });

  s.infra("user", 0, 0, { caption: "proxy config", title: "shopper", icon: "users", props: [{ key: "upstreams", value: Object.values(ips).join(", "), tone: "warning" }] });
  for (const id of ["p1", "p2", "p3"]) s.edge(`user-${id}`, "user", id, { label: ips[id], variant: "chaos" });
  s.step({
    title: "Hard-code every container IP",
    narrative: "Traffic has to reach them somehow, so you write the three IPs into the proxy config by hand.",
    insight: "Any container that moves or restarts with a new IP silently breaks this list.",
    code: "hardcode",
    active: ["user"],
    traffic: ["p1", "p2", "p3"].map((id, i) => ({ edge: `user-${id}`, label: "GET /cart", delay: i * 0.2 })),
  });

  s.patchInfra("p1", { status: "down", tone: "danger" }).prop("p1", "ip", "10.0.0.5 (dead)", "danger");
  s.metric("failed requests", "1 in 3", { tone: "danger", bar: 0.33 });
  s.step({
    title: "3 am: a container crashes",
    narrative: "shop-api on prod-1 runs out of memory and exits. The proxy still sends every third request to its IP.",
    insight: "Crashes are normal. What matters is who notices.",
    code: "crash",
    active: ["p1", "user"],
    packet: { edge: "user-p1", label: "connection refused", tone: "danger" },
  });

  s.metric("failed requests", "~2,000 by 9 am", { tone: "danger", bar: 1 });
  s.step({
    title: "Nothing restarts it",
    narrative: "No one is comparing *what should run* with *what is running*. The copy stays dead, and one in three shoppers sees an error, for hours.",
    insight: "Without a control loop, \"desired state\" exists only in your head.",
    code: "nothing",
    active: ["user", "p1"],
    traffic: [
      { edge: "user-p1", label: "502", tone: "danger" },
      { edge: "user-p2", label: "200", tone: "success", delay: 0.2 },
      { edge: "user-p3", label: "200", tone: "success", delay: 0.4 },
    ],
  });

  s.prop("dev", "on call", "woken up", "danger");
  s.patchInfra("p1", { status: "up", tone: undefined }).prop("p1", "ip", "10.0.0.9 (new)", "warning");
  s.prop("user", "upstreams", "edit by hand: 10.0.0.9, …", "danger");
  s.step({
    title: "You fix it by hand",
    narrative: "You wake up, SSH in, `docker run` again, get a **new IP**, and edit the proxy config. Next week, on another server, again.",
    insight: "Every manual fix is toil that a reconcile loop and a Service would do for you.",
    code: "manual",
    active: ["dev", "p1", "user"],
    packet: { edge: "dev-p1", label: "docker run", tone: "warning" },
  });
  return s.steps;
}

export const k8sBasics: PatternDefinition = {
  id: "k8sBasics",
  name: "Pods, Deployments & Services",
  category: "orchestration",
  tagline: "Say how many copies you want; Kubernetes keeps it true",
  intent: "A Deployment keeps the desired number of pods running across nodes; a Service gives those changing pods one stable name.",
  controls: [
    { type: "toggle", key: "deletePod", label: "Delete a pod", icon: "power" },
    { type: "toggle", key: "nodeDies", label: "A node dies", icon: "unplug" },
  ],
  defaultConfig: { deletePod: false, nodeDies: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 50], [32, 50], [32, 15], [68, 20], [68, 50], [68, 80]],
    edges: [[0, 1], [1, 3], [1, 4], [1, 5], [2, 3], [2, 4], [2, 5]],
  },
  snippets: () => import("./snippets/k8sBasics"),
  anti: {
    title: "Run containers by hand with docker run",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "You run several services, each with several copies, across more than a couple of servers.",
      "You want crashed copies and dead servers replaced automatically, without someone being paged.",
      "Callers should reach a service by a **stable name** while its copies come and go (deploys, scaling, failures).",
    ],
    avoidWhen: [
      "A single small app on one server: a managed platform (Cloud Run, App Runner, Heroku-style) or plain Docker Compose is far simpler.",
      "Your team has no time to learn and operate it; a self-run cluster is a product of its own. Prefer a managed one (EKS, GKE, AKS).",
      "Don't create bare pods by hand: nothing recreates them. Always go through a Deployment (or StatefulSet / Job).",
    ],
    related: [
      { id: "containerVsVm", note: "What a pod's containers actually are." },
      { id: "loadBalancer", note: "A Service is a built-in load balancer in front of the pods." },
      { id: "selfHealing", note: "Probes and restarts: how Kubernetes decides a pod is unhealthy." },
      { id: "rollingUpdate", note: "Changing the image of a Deployment without downtime." },
    ],
  },
  interview: {
    pitch:
      "Kubernetes is a **control loop**: you declare desired state, and controllers keep comparing it with actual state and fix the difference. A **Pod** is the smallest unit, one or more containers with one IP, and it is disposable. A **Deployment** says \"keep N pods of this image running\" and recreates any that die, and the **scheduler** picks a node for each new pod. Because pod IPs keep changing, a **Service** gives them one stable name and virtual IP and load-balances across the ready pods it selects by label.",
    followUps: [
      {
        level: "beginner",
        q: "Why not just create pods directly?",
        a: "A bare pod is not recreated if it dies or its node fails. A Deployment (through a ReplicaSet) watches the count and replaces lost pods, and also handles rolling updates and rollbacks.",
      },
      {
        level: "beginner",
        q: "What is a pod?",
        a: "The smallest thing Kubernetes runs: one container, or a few that belong together and share one IP address. Pods are **disposable**. If one dies, a new one with a new IP takes its place.",
      },
      {
        level: "experienced",
        q: "How does a Service know which pods to send traffic to?",
        a: "Through a **label selector** (e.g. `app: shop-api`). Kubernetes keeps an EndpointSlice of the IPs of matching pods that pass their **readiness probe**; kube-proxy routes the Service IP to them.",
      },
      {
        level: "experienced",
        q: "What are the Service types?",
        a: "**ClusterIP** (internal only, the default), **NodePort** (a port on every node), **LoadBalancer** (asks the cloud for an external load balancer). For HTTP routing by host or path you add an **Ingress** or Gateway in front.",
      },
      {
        level: "experienced",
        q: "What happens when a node dies?",
        a: "The node stops sending heartbeats and is marked NotReady; after a timeout (about 5 minutes by default) its pods are evicted, and the Deployment creates replacements on healthy nodes.",
      },
      {
        level: "senior",
        q: "When would you tell a team not to use Kubernetes?",
        a: "When they have a few services and nobody to run a cluster. Upgrades, networking, security and on-call all cost time. A managed container service or a plain platform does the job with less work. Kubernetes pays off with many services, several teams, or needs the simpler tools can't meet. Then have one platform team own it.",
      },
    ],
    tradeoffs: [
      "Self-healing and a standard way to deploy everything, at the cost of real complexity to learn and run.",
      "Declarative YAML is reviewable and repeatable, but debugging spans many layers (pod, node, network, DNS).",
      "Managed clusters (EKS, GKE, AKS) remove control-plane work but still leave you the nodes, upgrades and costs.",
    ],
    numbers: [
      "Recreating a crashed pod: seconds (plus image pull time)",
      "Node failure → pods evicted: about 5 minutes by default",
      "Limits: about 110 pods per node, 5,000 nodes per cluster",
    ],
  },
  refactor: [
    {
      title: "Describe it, don't do it: a Deployment",
      narrative: "Stop SSHing in. Write a Deployment that says *3 replicas of shop-api:1* and let Kubernetes create and replace the pods.",
      insight: "The desired state now lives in the system, not in your head.",
      code: "apply",
      cut: ["dev"],
      add: ["deploy"],
      wire: ["deploy-p1", "deploy-p2", "deploy-p3"],
    },
    {
      title: "Put a Service in front",
      narrative: "Delete the hard-coded IP list. A Service with a stable name tracks the pods' IPs for you.",
      insight: "Callers depend on a name, so pods can come and go freely.",
      code: "service",
      cut: ["user-p1", "user-p2", "user-p3"],
      add: ["svc"],
      wire: ["svc-p1", "svc-p2", "svc-p3", "user-svc"],
    },
    {
      title: "Hand the servers to the cluster",
      narrative: "The servers become **nodes** of one cluster; the scheduler decides where each pod runs and the controller keeps the count right.",
      insight: "A crash at 3 am is now a log line, not a page.",
      code: "reconcile",
      add: ["cluster", "node1", "node2"],
    },
  ],
};
