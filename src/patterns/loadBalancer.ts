import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const ALGOS = ["roundRobin", "least"] as const;
type Algo = (typeof ALGOS)[number];

const SERVERS = ["s1", "s2", "s3"] as const;
type ServerId = (typeof SERVERS)[number];
const NAME: Record<ServerId, string> = { s1: "server-1", s2: "server-2", s3: "server-3" };

function build(config: PatternConfig): SimStep[] {
  const algo: Algo = readString(config, "algo", ALGOS, "roundRobin");
  const crash = readBool(config, "crash");
  const s = new Scene();
  const served: Record<ServerId, number> = { s1: 0, s2: 0, s3: 0 };
  let total = 0;

  s.infra("users", 0, 0, { caption: "clients", title: "Users", icon: "users", props: [{ key: "requests", value: "0" }] });
  s.infra("lb", 0, 0, {
    caption: "load balancer",
    title: "Load Balancer",
    icon: "split",
    props: [
      { key: "algorithm", value: algo === "least" ? "least connections" : "round robin" },
      { key: "healthy", value: "3 / 3", tone: "success" },
    ],
  });
  for (const id of SERVERS) {
    s.infra(id, 0, 0, {
      caption: "app server",
      title: NAME[id],
      icon: "server",
      status: "up",
      props: [{ key: "served", value: "0" }],
      load: 0.08,
    });
    s.edge(`lb-${id}`, "lb", id);
  }
  s.edge("users-lb", "users", "lb", { label: "app.example.com" });

  s.mem("pool", "[server-1, server-2, server-3]", "ref").mem("algorithm", algo === "least" ? "least connections" : "round robin");
  s.metric("healthy servers", "3 / 3", { tone: "success", bar: 1 }).metric("errors", "0", { tone: "success" });
  s.step({
    title: "Three identical servers, one address",
    narrative: "Users only know **one address**. Behind it, a load balancer sits in front of three identical copies of the app.",
    insight: "Users never talk to a server directly, so you can add, remove or restart servers without anyone noticing.",
    code: "pool",
    active: ["lb", ...SERVERS],
  });

  s.step({
    title: "Health checks, every few seconds",
    narrative: "The load balancer pings each server's `/health` page. A server that answers stays in the rotation.",
    insight: "The balancer only sends real traffic to servers it has recently seen alive.",
    code: "health",
    active: ["lb", ...SERVERS],
    packet: { edge: "lb-s1", label: "GET /health", tone: "success" },
    traffic: [
      { edge: "lb-s2", label: "GET /health", tone: "success", delay: 0.15 },
      { edge: "lb-s3", label: "GET /health", tone: "success", delay: 0.3 },
    ],
  });

  s.prop("users", "requests", "6", "accent");
  s.metric("in flight", "6");
  s.step({
    title: "Six requests arrive at once",
    narrative: "Six people open the app at the same moment. All six requests reach the **same address**: the load balancer.",
    insight: "However many servers there are, the outside world sees one stable entry point.",
    code: "requests",
    active: ["users", "lb"],
    packet: { edge: "users-lb", label: "req-1" },
    traffic: [
      { edge: "users-lb", label: "req-2", delay: 0.25 },
      { edge: "users-lb", label: "req-3", delay: 0.5 },
      { edge: "users-lb", label: "req-4", delay: 0.75 },
    ],
  });

  const send = (pairs: Array<[ServerId, number]>) => {
    for (const [id] of pairs) {
      served[id]++;
      total++;
      s.prop(id, "served", served[id], "accent");
      s.patchInfra(id, { load: Math.min(0.95, 0.08 + served[id] * 0.17) });
    }
    s.metric("served", `${served.s1} · ${served.s2} · ${served.s3}`, { bar: total / 9 });
    return pairs.map(([id, n], i) => ({ edge: `lb-${id}`, label: `req-${n}`, delay: i * 0.3 }));
  };

  if (algo === "roundRobin") {
    const first = send([["s1", 1], ["s2", 2], ["s3", 3]]);
    s.step({
      title: "Round robin: 1 → 2 → 3",
      narrative: "The balancer deals requests like cards: **req-1** to server-1, **req-2** to server-2, **req-3** to server-3.",
      insight: "Round robin needs no information about the servers, which is why it's the default almost everywhere.",
      code: "pick",
      active: ["lb", ...SERVERS],
      packet: first[0],
      traffic: first.slice(1),
    });
    const second = send([["s1", 4], ["s2", 5], ["s3", 6]]);
    s.step({
      title: "…and around again",
      narrative: "Requests 4, 5 and 6 go round the same circle. Every server ends up with **two** requests.",
      insight: "With similar requests, taking turns spreads the work evenly.",
      code: "pick",
      active: ["lb", ...SERVERS],
      packet: second[0],
      traffic: second.slice(1),
    });
  } else {
    s.prop("s1", "open", "3 slow uploads", "warning").patchInfra("s1", { load: 0.85, status: "busy" });
    s.mem("open connections", "server-1: 3 · server-2: 0 · server-3: 0");
    const first = send([["s2", 1], ["s3", 2]]);
    s.step({
      title: "Least connections: skip the busy one",
      narrative: "server-1 is stuck with **3 slow uploads**. The balancer counts open connections and sends new requests to whoever has the fewest.",
      insight: "Round robin would still give server-1 a third of the traffic and make those users wait.",
      code: "least",
      active: ["lb", "s2", "s3"],
      packet: first[0],
      traffic: first.slice(1),
    });
    const second = send([["s2", 3], ["s3", 4], ["s2", 5], ["s3", 6]]);
    s.mem("open connections", "server-1: 3 · server-2: 3 · server-3: 3");
    s.step({
      title: "The busy server gets a break",
      narrative: "Requests keep going to server-2 and server-3 until they are as busy as server-1. Then all three share again.",
      insight: "Least connections adapts when some requests are much heavier than others, like uploads or video calls.",
      code: "least",
      active: ["lb", "s2", "s3"],
      packet: second[0],
      traffic: second.slice(1),
    });
  }

  s.metric("in flight", "0");
  s.step({
    title: "Answers come back the same way",
    narrative: "Each server replies to the balancer, which passes the answer back to the right user. Nobody knows which server helped them.",
    insight: "Because every server runs the same code, it doesn't matter which one answers.",
    code: "forward",
    active: ["users", "lb", ...SERVERS],
    packet: { edge: "lb-s1", label: "200 OK", tone: "success", reverse: true },
    traffic: [
      { edge: "lb-s2", label: "200 OK", tone: "success", reverse: true, delay: 0.15 },
      { edge: "lb-s3", label: "200 OK", tone: "success", reverse: true, delay: 0.3 },
      { edge: "users-lb", label: "200 OK", tone: "success", reverse: true, delay: 0.6 },
    ],
  });

  if (crash) {
    s.patchInfra("s2", { status: "down", load: 0 });
    s.mem("server-2", "crashed", "error");
    s.step({
      title: "server-2 crashes",
      narrative: "server-2 runs out of memory and dies. The balancer **doesn't know yet**: it still lists 3 healthy servers.",
      insight: "Failures are normal at scale. The question is how fast you notice.",
      code: "crash",
      active: ["s2"],
    });

    s.prop("lb", "healthy", "2 / 3", "warning");
    s.metric("healthy servers", "2 / 3", { tone: "warning", bar: 2 / 3 });
    s.mem("pool", "[server-1, server-3]", "new");
    s.step({
      title: "The health check notices",
      narrative: "The next `/health` ping to server-2 **times out**. The balancer takes it out of the rotation.",
      insight: "Health checks turn a crash into a smaller pool, not an outage.",
      code: "health",
      active: ["lb", "s2"],
      packet: { edge: "lb-s2", label: "timeout ✗", tone: "danger" },
    });

    s.prop("users", "requests", "9", "accent");
    const around = send([["s1", 7], ["s3", 8], ["s1", 9]]);
    s.step({
      title: "Traffic flows around the hole",
      narrative: "Requests 7, 8 and 9 only go to server-1 and server-3. Users see **zero errors**.",
      insight: "Two servers carry the load until server-2 is restarted and passes its health check again.",
      code: "skip",
      active: ["lb", "s1", "s3"],
      packet: around[0],
      traffic: around.slice(1),
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("users", 0, 0, { caption: "clients", title: "Users", icon: "users", props: [{ key: "requests", value: "0" }] });
  s.infra("s1", 0, 0, {
    caption: "the only server",
    title: "server",
    icon: "server",
    status: "up",
    props: [{ key: "queue", value: "0" }],
    load: 0.1,
  });
  s.edge("users-s1", "users", "s1", { label: "app.example.com" });

  s.mem("servers", "1");
  s.metric("p95 latency", "80 ms", { tone: "success", bar: 0.03 }).metric("errors", "0", { tone: "success" });
  s.step({
    title: "One server, one address",
    narrative: "The whole app runs on **one machine**. Its address is the site's address.",
    insight: "Simple to start with, but everything now depends on this one box.",
    code: "one",
    active: ["users", "s1"],
  });

  s.prop("users", "requests", "6", "accent").prop("s1", "queue", "6", "warning").patchInfra("s1", { load: 0.92, status: "busy" });
  s.step({
    title: "Six requests arrive at once",
    narrative: "All six requests hit the same machine. It can only work on a few at a time, so the rest **wait in a queue**.",
    insight: "There is nowhere else for extra traffic to go.",
    code: "burst",
    active: ["users", "s1"],
    packet: { edge: "users-s1", label: "req-1" },
    traffic: [
      { edge: "users-s1", label: "req-2", delay: 0.2 },
      { edge: "users-s1", label: "req-3", delay: 0.4 },
      { edge: "users-s1", label: "req-4", delay: 0.6 },
    ],
  });

  s.metric("p95 latency", "480 ms", { tone: "warning", bar: 0.2 });
  s.step({
    title: "Everyone waits in line",
    narrative: "The last person in the queue waits for the five before them: **480 ms** instead of 80 ms. On a busy day it becomes seconds.",
    insight: "A bigger machine only raises the ceiling. You still hit it, and it costs far more.",
    code: "slow",
    active: ["s1"],
    packet: { edge: "users-s1", label: "slow 200", tone: "warning", reverse: true },
  });

  s.patchInfra("s1", { status: "down", load: 0 });
  s.metric("errors", "100%", { tone: "danger", bar: 1 });
  s.mem("servers", "0 healthy", "error");
  s.step({
    title: "The server crashes",
    narrative: "The machine runs out of memory and dies. There is **no spare**, so the whole site is down.",
    insight: "One server is a single point of failure: when it goes, everything goes.",
    code: "crash",
    active: ["s1"],
  });
  s.step({
    title: "Every request fails",
    narrative: "New requests get *connection refused* until someone wakes up and restarts the machine.",
    insight: "Nobody can route around a failure when there's only one path.",
    code: "crash",
    active: ["users", "s1"],
    packet: { edge: "users-s1", label: "connection refused", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const loadBalancer: PatternDefinition = {
  id: "loadBalancer",
  name: "Load Balancer",
  category: "scaling",
  tagline: "One address, many servers sharing the work",
  intent: "Spread incoming requests across identical servers and route around the ones that fail.",
  controls: [
    {
      type: "select",
      key: "algo",
      label: "Algorithm",
      options: [
        { value: "roundRobin", label: "Round robin", icon: "reset" },
        { value: "least", label: "Least connections", icon: "gauge" },
      ],
    },
    { type: "toggle", key: "crash", label: "Crash server-2", icon: "power" },
  ],
  defaultConfig: { algo: "roundRobin", crash: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 40], [42, 40], [82, 12], [82, 40], [82, 68]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4]],
  },
  snippets: () => import("./snippets/loadBalancer"),
  anti: {
    title: "One server for everyone",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "One server can't keep up, and you'd rather add **more machines** than buy a bigger one.",
      "The site must stay up when a server crashes or is restarted for a deploy.",
      "Your servers are **stateless**: any of them can answer any request.",
    ],
    avoidWhen: [
      "A small app with little traffic: one server plus backups is simpler and cheaper.",
      "Servers keep user sessions in memory: fix that first (move sessions to Redis), or users get logged out when they switch servers.",
    ],
    related: [
      { id: "circuitBreaker", note: "Health checks are the balancer's version of a breaker: stop sending traffic to what's broken." },
      { id: "retry", note: "A good balancer retries a failed request on a *different* server." },
      { id: "proxy", note: "A load balancer is a reverse proxy: it stands in front of the servers and forwards requests." },
      { id: "cacheAside", note: "Once traffic is spread out, the database becomes the bottleneck. A cache is usually the next step." },
    ],
  },
  interview: {
    pitch:
      "A load balancer gives users **one address** and spreads their requests across several identical servers. It health-checks each server and stops sending traffic to any that fail, so one crash doesn't take the site down. Because the servers are stateless, I can add more when traffic grows. That's **horizontal scaling**.",
    followUps: [
      {
        level: "beginner",
        q: "What happens to users when one server crashes?",
        a: "The load balancer keeps checking each server. When one stops answering, it's taken off the list, and new requests go to the others. Most users notice nothing. A few requests that were already on that server may fail and need a retry.",
      },
      {
        level: "beginner",
        q: "What is the difference between scaling up and scaling out?",
        a: "**Scaling up** means buying a bigger machine. It's simple, but there's a limit, and one crash still stops everything. **Scaling out** means adding more machines behind a load balancer. You can keep adding, and one crash is fine.",
      },
      {
        level: "experienced",
        q: "Layer 4 or layer 7?",
        a: "L4 routes by IP and port only: very fast, but it can't see the URL. L7 reads the HTTP request, so it can send `/api` and `/images` to different pools and handle TLS. Most web apps use L7 (nginx, AWS ALB, Envoy).",
      },
      {
        level: "experienced",
        q: "Isn't the load balancer itself a single point of failure?",
        a: "Yes, so you run **two** (active and standby, sharing a floating IP), or use a managed balancer that's already replicated. DNS can also point at several balancers.",
      },
      {
        level: "experienced",
        q: "What about logged-in users and sessions?",
        a: "If sessions live in one server's memory, the user must keep hitting that server (**sticky sessions**), which hurts balancing and failover. Better: keep servers stateless and store sessions in Redis or a signed cookie.",
      },
      {
        level: "experienced",
        q: "Which algorithm would you choose?",
        a: "**Round robin** when requests cost about the same. **Least connections** when some are long (uploads, websockets). **Consistent hashing** when the same key should land on the same server, e.g. for per-server caches.",
      },
      {
        level: "senior",
        q: "One server dies, and then the others fall over one by one. Why?",
        a: "The remaining servers got its traffic and were already near their limit. As they slow down, clients **retry**, which adds even more load. This is a **cascading failure**. Keep spare room, so that losing one server is fine. Reject extra requests early (**load shedding**), limit retries, and warm up new servers slowly. If *all* health checks fail, keep sending traffic, because the check itself may be wrong.",
      },
    ],
    tradeoffs: [
      "One extra network hop, usually under a millisecond. Worth it for the availability.",
      "Health-check interval vs detection time: checks every 5 s with 3 strikes means a dead server can get traffic for ~15 s. Retrying on another server hides that from users.",
      "Stateless servers make balancing easy, but session data has to move somewhere shared (Redis, database, cookie).",
    ],
    numbers: [
      "nginx on one machine: tens of thousands of requests / s",
      "Health checks: every 5–10 s, mark down after 2–3 failures",
      "Added latency inside one data centre: < 1 ms",
    ],
  },
  refactor: [
    {
      title: "Put a load balancer in front",
      narrative: "Users now talk to the balancer's address. For the moment it forwards everything to the one server.",
      insight: "Adding the balancer first changes nothing for users, but it gives you a place to add servers later.",
      code: "forward",
      cut: ["users-s1"],
      add: ["lb", "users"],
      wire: ["users-lb", "lb-s1"],
    },
    {
      title: "Add two identical servers",
      narrative: "Start two more copies of the same app and register them with the balancer.",
      insight: "The servers must be identical and stateless, so any of them can answer any request.",
      code: "pool",
      add: ["s1", "s2", "s3"],
      wire: ["lb-s2", "lb-s3"],
    },
    {
      title: "Take turns",
      narrative: "The balancer spreads requests across the pool with round robin.",
      insight: "Three servers now share the load that crushed one.",
      code: "pick",
    },
    {
      title: "Health-check every server",
      narrative: "The balancer pings each server and drops any that stop answering.",
      insight: "A crash now shrinks the pool instead of taking the site down.",
      code: "health",
    },
  ],
};
