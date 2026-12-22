import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const SERVICES = ["users", "orders", "pay"] as const;
type ServiceId = (typeof SERVICES)[number];
const NAME: Record<ServiceId, string> = { users: "users-service", orders: "orders-service", pay: "payments-service" };
const PATH: Record<ServiceId, string> = { users: "/users", orders: "/orders", pay: "/pay" };

function clients(s: Scene) {
  s.infra("mobile", 0, 0, { caption: "client", title: "Mobile app", icon: "phone", props: [{ key: "sent", value: "0" }] });
  s.infra("web", 0, 0, { caption: "client", title: "Website", icon: "globe", props: [{ key: "sent", value: "0" }] });
}

function services(s: Scene) {
  for (const id of SERVICES) {
    s.infra(id, 0, 0, {
      caption: "service",
      title: NAME[id],
      icon: id === "pay" ? "wallet" : id === "orders" ? "cart" : "users",
      status: "up",
      props: [{ key: "handled", value: "0" }],
      load: 0.1,
    });
  }
}

function build(config: PatternConfig): SimStep[] {
  const noToken = readBool(config, "noToken");
  const slowOrders = readBool(config, "slowOrders");
  const s = new Scene();
  const handled: Record<ServiceId, number> = { users: 0, orders: 0, pay: 0 };

  clients(s);
  s.infra("gw", 0, 0, {
    caption: "api gateway",
    title: "api.shop.com",
    icon: "shield",
    props: [
      { key: "routes", value: "/users · /orders · /pay" },
      { key: "auth", value: "JWT" },
      { key: "rate limit", value: "100 / min per client" },
    ],
  });
  services(s);
  s.group("private", { title: "private network", members: [...SERVICES], icon: "network" });
  s.edge("mobile-gw", "mobile", "gw");
  s.edge("web-gw", "web", "gw", { label: "https://api.shop.com" });
  for (const id of SERVICES) s.edge(`gw-${id}`, "gw", id, { label: PATH[id] });

  s.mem("routes", "/users → users · /orders → orders · /pay → payments", "ref");
  s.metric("requests", "0").metric("rejected at gateway", "0", { tone: "success" });
  s.step({
    title: "One front door for every client",
    narrative: "The mobile app and the website only know **one address**: the gateway. The three services sit behind it on a private network.",
    insight: "Clients never learn where the services live, so you can move, split or rename services freely.",
    code: "routes",
    active: ["mobile", "web", "gw"],
  });

  s.prop("mobile", "sent", "1", "accent").prop("web", "sent", "2", "accent");
  s.mem("Authorization", "Bearer eyJhbGci… (user: asha)", "new");
  s.metric("requests", "3");
  s.step({
    title: "Check the login token once",
    narrative: "Every request carries a **JWT** login token. The gateway checks its signature and expiry before anything else.",
    insight: "Login is checked in one place, so the services don't each need their own copy of the auth code.",
    code: "auth",
    active: ["mobile", "web", "gw"],
    packet: { edge: "mobile-gw", label: "GET /orders/7 + JWT" },
    traffic: [
      { edge: "web-gw", label: "GET /users/42 + JWT", delay: 0.25 },
      { edge: "web-gw", label: "POST /pay + JWT", delay: 0.5 },
    ],
  });

  s.mem("rate limit · asha", "3 of 100 this minute");
  s.step({
    title: "Rate limit per client",
    narrative: "The gateway counts requests per user. Asha has used **3 of 100** this minute, so all three may pass.",
    insight: "One noisy client can't use up the capacity every other user needs.",
    code: "limit",
    active: ["gw"],
  });

  s.mem("X-Request-ID", "req-101 · req-102 · req-103", "new");
  s.step({
    title: "Stamp a request id",
    narrative: "Each request gets a header `X-Request-ID: req-101`. Every service logs it, so one search finds the whole journey.",
    insight: "When something fails, the request id ties the gateway log to the service log.",
    code: "reqid",
    active: ["gw"],
  });

  for (const id of SERVICES) {
    handled[id]++;
    s.prop(id, "handled", handled[id], "accent").patchInfra(id, { load: 0.3 });
  }
  s.step({
    title: "Route by path",
    narrative: "The gateway reads the first part of the path: `/orders` goes to orders-service, `/users` to users-service, `/pay` to payments-service.",
    insight: "The routing table is config, not client code: change it and no app needs an update.",
    code: "route",
    active: ["gw", ...SERVICES],
    packet: { edge: "gw-orders", label: "req-101" },
    traffic: [
      { edge: "gw-users", label: "req-102", delay: 0.2 },
      { edge: "gw-pay", label: "req-103", delay: 0.4 },
    ],
  });

  for (const id of SERVICES) s.patchInfra(id, { load: 0.1 });
  s.step({
    title: "Answers come back through the gateway",
    narrative: "Each service replies to the gateway, which passes the answer back to the right client.",
    insight: "Clients see one API, even though three teams run three separate services behind it.",
    code: "forward",
    active: ["mobile", "web", "gw", ...SERVICES],
    packet: { edge: "gw-orders", label: "200 OK", tone: "success", reverse: true },
    traffic: [
      { edge: "gw-users", label: "200 OK", tone: "success", reverse: true, delay: 0.15 },
      { edge: "gw-pay", label: "200 OK", tone: "success", reverse: true, delay: 0.3 },
      { edge: "mobile-gw", label: "200 OK", tone: "success", reverse: true, delay: 0.6 },
      { edge: "web-gw", label: "200 OK", tone: "success", reverse: true, delay: 0.75 },
    ],
  });

  if (noToken) {
    s.prop("web", "sent", "3", "accent");
    s.mem("Authorization", "(missing)", "error");
    s.metric("rejected at gateway", "1", { tone: "warning" });
    s.step({
      title: "No login token: 401 at the door",
      narrative: "A request arrives **without a token**. The gateway answers `401 Unauthorized` straight away.",
      insight: "Bad requests are stopped at the edge, before they cost any service a single CPU cycle.",
      code: "reject",
      active: ["web", "gw"],
      packet: { edge: "web-gw", label: "GET /orders (no token)", tone: "warning" },
      traffic: [{ edge: "web-gw", label: "401 Unauthorized", tone: "danger", reverse: true, delay: 0.6 }],
    });
    s.step({
      title: "The services never saw it",
      narrative: "Look at the `handled` counters: they didn't move. orders-service doesn't even know someone tried.",
      insight: "Services can trust that every request they get has already passed the login check.",
      code: "reject",
      active: SERVICES.slice(),
    });
  }

  if (slowOrders) {
    s.patchInfra("orders", { status: "busy", load: 0.95 });
    s.prop("orders", "p99", "8 s", "danger");
    s.mem("timeout · orders", "3 s", "error");
    s.step({
      title: "orders-service is slow",
      narrative: "orders-service is stuck on a slow database query. The gateway waits **3 seconds**, then gives up and answers `504 Gateway Timeout`.",
      insight: "A timeout at the gateway means a slow service can't hold every client's connection open forever.",
      code: "timeout",
      active: ["gw", "orders"],
      packet: { edge: "gw-orders", label: "req-104 …", tone: "warning" },
      traffic: [{ edge: "mobile-gw", label: "504 Gateway Timeout", tone: "danger", reverse: true, delay: 0.7 }],
    });
    handled.users++;
    handled.pay++;
    s.prop("users", "handled", handled.users, "accent").prop("pay", "handled", handled.pay, "accent");
    s.step({
      title: "Other routes are still fine",
      narrative: "`/users` and `/pay` keep answering in milliseconds. Only the orders screen shows an error.",
      insight: "One slow service hurts one feature, not the whole app.",
      code: "route",
      active: ["gw", "users", "pay"],
      packet: { edge: "gw-users", label: "200 OK", tone: "success", reverse: true },
      traffic: [{ edge: "gw-pay", label: "200 OK", tone: "success", reverse: true, delay: 0.3 }],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  clients(s);
  services(s);
  for (const c of ["mobile", "web"] as const) {
    for (const id of SERVICES) s.edge(`${c}-${id}`, c, id, { variant: "chaos", label: c === "web" ? undefined : `10.0.0.1${SERVICES.indexOf(id) + 1}` });
  }
  s.mem("addresses in the app", "users 10.0.0.11 · orders 10.0.0.12 · pay 10.0.0.13", "ref");
  s.metric("addresses each client knows", "3", { tone: "warning" });
  s.step({
    title: "Every client knows every service",
    narrative: "The mobile app and the website call each service **directly**, so both ship with all three addresses.",
    insight: "Six wires for two clients and three services, and it grows with every new one.",
    code: "direct",
    active: ["mobile", "web"],
    packet: { edge: "mobile-orders", label: "GET /orders", tone: "warning" },
    traffic: [
      { edge: "web-users", label: "GET /users", tone: "warning", delay: 0.3 },
      { edge: "web-pay", label: "POST /pay", tone: "warning", delay: 0.5 },
    ],
  });

  for (const id of SERVICES) s.prop(id, "auth code", "own copy", "warning");
  s.prop("pay", "auth code", "old copy (bug)", "danger");
  s.step({
    title: "Each service checks login on its own",
    narrative: "Three teams copy the login check into three services. payments-service has an **older copy** that still accepts expired tokens.",
    insight: "Copy-pasted security drifts apart, and the weakest copy is the one attackers find.",
    code: "auth",
    active: [...SERVICES],
  });

  s.mem("orders-service", "moved to 10.0.0.42", "new");
  s.prop("orders", "address", "10.0.0.42", "accent");
  s.step({
    title: "orders-service moves",
    narrative: "The orders team moves to a new machine at **10.0.0.42**. The app in users' phones still has the old address.",
    insight: "Internal changes now need an app release, and people don't update apps quickly.",
    code: "moved",
    active: ["orders"],
  });

  s.metric("orders screen errors", "100%", { tone: "danger", bar: 1 });
  s.step({
    title: "The orders screen breaks",
    narrative: "Every phone that hasn't updated gets *connection refused* on the orders screen, maybe for weeks.",
    insight: "When clients hard-code service addresses, a routine move becomes an outage.",
    code: "broken",
    active: ["mobile", "orders"],
    packet: { edge: "mobile-orders", label: "connection refused", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const apiGateway: PatternDefinition = {
  id: "apiGateway",
  name: "API Gateway",
  category: "traffic",
  tagline: "One front door that checks, limits and routes every request",
  intent: "Put a single entry point in front of your services that handles login, rate limits and routing for every client.",
  controls: [
    { type: "toggle", key: "noToken", label: "No login token", icon: "lock" },
    { type: "toggle", key: "slowOrders", label: "orders-service is slow", icon: "timer" },
  ],
  defaultConfig: { noToken: false, slowOrders: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 25], [10, 65], [45, 45], [85, 15], [85, 45], [85, 75]],
    edges: [[0, 2], [1, 2], [2, 3], [2, 4], [2, 5]],
  },
  snippets: () => import("./snippets/apiGateway"),
  anti: {
    title: "Clients call every service directly",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "You have **several services** and more than one kind of client (app, website, partners).",
      "Login, rate limits and logging should be done **once**, not re-built in every service.",
      "You want to move, split or rename services without shipping a new app.",
    ],
    avoidWhen: [
      "One app behind one server: a plain load balancer or reverse proxy is enough.",
      "Putting business logic in the gateway: keep it to routing and cross-cutting checks, or it turns into a new monolith.",
      "You can't run it highly available: the gateway sits on every request, so it must not be a single point of failure.",
    ],
    related: [
      { id: "rateLimiter", note: "Gateways usually enforce rate limits; the rate limiter lesson shows how the counting works." },
      { id: "loadBalancer", note: "A load balancer spreads traffic over copies of one service; a gateway picks *which* service." },
      { id: "microservices", note: "Gateways become necessary once one app is split into many services." },
      { id: "proxy", note: "A gateway is a reverse proxy with extra jobs: auth, limits, routing." },
    ],
  },
  interview: {
    pitch:
      "An API gateway is the **single entry point** for all clients. It checks the login token, applies rate limits, adds a request id and routes each request by path to the right service. Services stay on a private network and don't repeat this work. I'd run several gateway instances behind a load balancer so it isn't a single point of failure.",
    followUps: [
      {
        level: "beginner",
        q: "What's the difference between an API gateway and a load balancer?",
        a: "A load balancer spreads traffic across **copies of the same** service. A gateway routes to **different** services by path or header, and adds auth, rate limits and request ids. In practice a gateway often sits behind a load balancer.",
      },
      {
        level: "beginner",
        q: "Why not let the app call each service directly?",
        a: "The app would need to know every service's address, and each service would have to check logins and limits by itself. With a gateway, the app knows **one address**, and those checks are written once.",
      },
      {
        level: "experienced",
        q: "Isn't the gateway a bottleneck or single point of failure?",
        a: "It's stateless, so run **several copies** behind a load balancer and scale them like any web tier. Keep it thin (no business logic) so it stays fast.",
      },
      {
        level: "experienced",
        q: "What is a BFF (backend for frontend)?",
        a: "A separate gateway per client type, e.g. one for mobile and one for web, so each can shape responses for its screen without the other's needs leaking in.",
      },
      {
        level: "experienced",
        q: "What happens when a downstream service is slow?",
        a: "Set a **timeout** per route (answer 504) and often a circuit breaker, so slow calls don't pile up and exhaust the gateway's connections.",
      },
      {
        level: "senior",
        q: "Every team's traffic goes through one gateway. How do you change it safely?",
        a: "Keep the routes in Git and let each team own its part. Check every change with automatic tests, then send it to a few gateway instances first (a **canary**) and watch errors before going further. Keep the last good config ready for a quick rollback. For very important traffic, run separate gateways, so that one mistake can't reach everything.",
      },
    ],
    tradeoffs: [
      "One extra network hop (a few ms) in exchange for one place to enforce login and limits.",
      "Central config is powerful but risky: one bad route change can break every client, so review and test it like code.",
      "A thin gateway scales well; a gateway with business logic becomes a bottleneck that every team must change.",
    ],
    numbers: [
      "Added latency per request: ~1–5 ms",
      "One gateway instance (Kong, Envoy, nginx): thousands to tens of thousands of requests / s",
      "Typical route timeouts: 1–5 s for user-facing APIs",
    ],
  },
  refactor: [
    {
      title: "Put a gateway in front",
      narrative: "Clients stop calling services directly. Both now talk to one address: `api.shop.com`.",
      insight: "Clients only need to know one address, which never changes.",
      code: "routes",
      cut: ["mobile-users", "mobile-orders", "mobile-pay", "web-users", "web-orders", "web-pay"],
      add: ["gw"],
      wire: ["mobile-gw", "web-gw"],
    },
    {
      title: "Route by path",
      narrative: "The gateway forwards `/users`, `/orders` and `/pay` to the right service on the private network.",
      insight: "A service can now move: update one route, and no client notices.",
      code: "route",
      add: ["private"],
      wire: ["gw-users", "gw-orders", "gw-pay"],
    },
    {
      title: "Check the login token once",
      narrative: "The gateway verifies the JWT. The three copied login checks can be deleted from the services.",
      insight: "One correct auth check beats three that slowly drift apart.",
      code: "auth",
    },
    {
      title: "Rate limits and request ids",
      narrative: "Add per-client limits and an `X-Request-ID` header at the gateway.",
      insight: "Cross-cutting jobs belong at the door, where every request passes.",
      code: "limit",
    },
  ],
};
