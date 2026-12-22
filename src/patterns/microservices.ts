import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const SERVICES = ["catalog", "cart", "pay"] as const;
type Svc = (typeof SERVICES)[number];
const NAME: Record<Svc, string> = { catalog: "catalog", cart: "cart", pay: "payments" };
const ICON = { catalog: "boxes", cart: "cart", pay: "wallet" } as const;
const DB: Record<Svc, string> = { catalog: "postgres", cart: "redis", pay: "postgres" };
const PATH: Record<Svc, string> = { catalog: "/catalog", cart: "/cart", pay: "/payments" };

function build(config: PatternConfig): SimStep[] {
  const crash = readBool(config, "crash");
  const sale = readBool(config, "sale");
  const s = new Scene();

  s.infra("users", 0, 0, { caption: "clients", title: "Shoppers", icon: "users", props: [{ key: "browsing", value: "yes", tone: "success" }] });
  s.infra("gw", 0, 0, { caption: "api gateway", title: "Gateway", icon: "split", props: [{ key: "routes", value: "/catalog · /cart · /payments" }] });
  s.edge("users-gw", "users", "gw", { label: "shop.example.com" });
  for (const id of SERVICES) {
    s.infra(id, 0, 0, {
      caption: "service",
      title: NAME[id],
      icon: ICON[id],
      status: "up",
      props: [
        { key: "version", value: "v1" },
        { key: "copies", value: "1" },
      ],
      load: 0.15,
    });
    s.infra(`${id}Db`, 0, 0, { caption: `${DB[id]} · own db`, title: `${NAME[id]}-db`, icon: "database", props: [] });
    s.edge(`gw-${id}`, "gw", id, { label: PATH[id] });
    s.edge(`${id}-${id}Db`, id, `${id}Db`);
  }

  s.mem("services", "catalog · cart · payments", "ref");
  s.metric("services up", "3 / 3", { tone: "success", bar: 1 }).metric("deploys today", "0");
  s.step({
    title: "Three small services, three databases",
    narrative: "The shop is split into **catalog**, **cart** and **payments**. Each is its own app, run by its own team, with **its own database**.",
    insight: "Splitting by business area means each piece can change, deploy and scale without the others.",
    code: "services",
    active: [...SERVICES],
  });

  s.step({
    title: "Requests come in through a gateway",
    narrative: "Shoppers only know one address. A **gateway** looks at the path and forwards `/catalog` to catalog, `/cart` to cart, `/payments` to payments.",
    insight: "The gateway hides the split: the app doesn't need to know how many services there are.",
    code: "gateway",
    active: ["users", "gw"],
    packet: { edge: "users-gw", label: "GET /catalog/shoes" },
    traffic: [{ edge: "gw-catalog", label: "/catalog/shoes", delay: 0.6 }],
  });

  s.prop("catalogDb", "rows", "shoes, bags, …", "accent");
  s.step({
    title: "Each service owns its data",
    narrative: "Catalog reads products from **catalog-db**. No other service is allowed to touch that database; they must ask catalog's API.",
    insight: "Owning your data is what lets a team change its tables without breaking anyone else.",
    code: "owns",
    active: ["catalog", "catalogDb"],
    packet: { edge: "catalog-catalogDb", label: "SELECT products" },
  });

  s.prop("cartDb", "asha", "1 × shoes", "accent");
  s.step({
    title: "Add to cart, then pay",
    narrative: "Adding shoes goes to **cart**, which saves it in its own Redis. Paying goes to **payments**, which writes to its own database.",
    insight: "Each request touches only the services it needs.",
    code: "route",
    active: ["gw", "cart", "pay", "cartDb", "payDb"],
    packet: { edge: "gw-cart", label: "POST /cart" },
    traffic: [
      { edge: "cart-cartDb", label: "save", delay: 0.5 },
      { edge: "gw-pay", label: "POST /payments", delay: 0.3 },
      { edge: "pay-payDb", label: "save", delay: 0.8 },
    ],
  });

  s.prop("catalog", "version", "v2", "success");
  s.metric("deploys today", "1");
  s.mem("deploy", "catalog v1 → v2 (others untouched)", "new");
  s.step({
    title: "Deploy one service alone",
    narrative: "The catalog team ships a new search feature: **catalog v2**. Cart and payments keep running **v1**, untouched.",
    insight: "Small, independent deploys are less risky and can happen many times a day.",
    code: "deploy",
    active: ["catalog"],
  });

  if (crash) {
    s.patchInfra("pay", { status: "down", load: 0 });
    s.metric("services up", "2 / 3", { tone: "warning", bar: 2 / 3 });
    s.mem("payments", "crashed: bug in new refund code", "error");
    s.step({
      title: "Payments crashes",
      narrative: "A bug in payments crashes it. Only the **payments** box goes down; catalog and cart are separate processes and keep running.",
      insight: "Separate processes mean a crash stays inside one service.",
      code: "crash",
      active: ["pay"],
    });

    s.prop("users", "browsing", "yes", "success");
    s.step({
      title: "Shoppers can still browse",
      narrative: "Shoppers keep browsing and filling carts. Only checkout shows *Payments is busy, try again in a minute*.",
      insight: "Partial failure beats total failure: the shop loses a few minutes of checkouts, not the whole site.",
      code: "isolate",
      active: ["users", "gw", "catalog", "cart"],
      packet: { edge: "gw-catalog", label: "200 shoes", tone: "success", reverse: true },
      traffic: [
        { edge: "gw-cart", label: "200 cart", tone: "success", reverse: true, delay: 0.2 },
        { edge: "gw-pay", label: "503", tone: "danger", reverse: true, delay: 0.4 },
      ],
    });
  }

  if (sale) {
    s.patchInfra("catalog", { status: "busy", load: 0.95 });
    s.metric("catalog load", "95%", { tone: "danger", bar: 0.95 });
    s.step({
      title: "Sale day: browsing goes 10×",
      narrative: "A big sale starts. Everyone is **browsing**, so catalog is swamped. Cart and payments are only a little busier.",
      insight: "Load is rarely even: usually one part of the app gets hammered.",
      code: "route",
      active: ["users", "gw", "catalog"],
      packet: { edge: "users-gw", label: "GET /catalog ×10" },
      traffic: [
        { edge: "gw-catalog", label: "×10", delay: 0.4 },
        { edge: "gw-catalog", label: "×10", delay: 0.6 },
        { edge: "gw-catalog", label: "×10", delay: 0.8 },
      ],
    });

    s.patchInfra("catalog", { status: "up", load: 0.35 });
    s.prop("catalog", "copies", "4", "success");
    s.metric("catalog load", "35%", { tone: "success", bar: 0.35 });
    s.mem("scale", "catalog ×4 · cart ×1 · payments ×1", "new");
    s.step({
      title: "Scale catalog only",
      narrative: "Run **4 copies of catalog** and leave cart and payments at 1. You pay for extra machines only where the load is.",
      insight: "Independent scaling is cheaper than copying the whole app.",
      code: "scale",
      active: ["catalog", "gw"],
      packet: { edge: "gw-catalog", label: "spread over 4", tone: "success" },
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("users", 0, 0, { caption: "clients", title: "Shoppers", icon: "users", props: [{ key: "browsing", value: "yes", tone: "success" }] });
  // Same id as the catalog service: in the refactor, what's left of the monolith becomes catalog.
  s.infra("catalog", 0, 0, {
    caption: "monolith",
    title: "shop-app",
    icon: "package",
    status: "up",
    props: [
      { key: "contains", value: "catalog + cart + payments" },
      { key: "version", value: "v1" },
      { key: "copies", value: "1" },
    ],
    load: 0.3,
  });
  s.infra("catalogDb", 0, 0, { caption: "postgres · shared", title: "shop-db", icon: "database", props: [{ key: "tables", value: "products, carts, payments" }] });
  s.edge("users-app", "users", "catalog", { label: "shop.example.com" });
  s.edge("catalog-catalogDb", "catalog", "catalogDb");

  s.metric("site up", "yes", { tone: "success" }).metric("deploys today", "0");
  s.step({
    title: "One app, one database",
    narrative: "Catalog, cart and payments live in **one codebase**, run as **one process**, and share **one database**.",
    insight: "For a small team this is simple and fast to build. The pain starts as it grows.",
    code: "one",
    active: ["catalog", "catalogDb"],
  });

  s.prop("catalog", "version", "v2", "warning");
  s.metric("deploys today", "1");
  s.step({
    title: "Any change ships everything",
    narrative: "A one-line fix in cart means rebuilding, testing and redeploying the **whole app**, payments included.",
    insight: "Every deploy risks every feature, so teams deploy less often.",
    code: "deploy",
    active: ["catalog"],
  });

  s.patchInfra("catalog", { status: "down", load: 0 });
  s.mem("crash", "bug in payments code", "error");
  s.step({
    title: "A bug in payments…",
    narrative: "A bug in the payments code runs out of memory and **kills the process**. That process is also catalog and cart.",
    insight: "In one process, one bad module can take everything down.",
    code: "crash",
    active: ["catalog"],
  });

  s.prop("users", "browsing", "no", "danger");
  s.metric("site up", "no", { tone: "danger", bar: 1 });
  s.step({
    title: "…crashes the whole shop",
    narrative: "Shoppers can't even **browse**. The whole site shows an error page until the app restarts.",
    insight: "A failure in one feature becomes an outage for all of them.",
    code: "down",
    active: ["users", "catalog"],
    packet: { edge: "users-app", label: "502", tone: "danger", reverse: true },
  });

  s.patchInfra("catalog", { status: "up", load: 0.35 });
  s.prop("users", "browsing", "yes", "success").prop("catalog", "copies", "4", "warning");
  s.metric("site up", "yes", { tone: "success" });
  s.mem("scale", "4 × (catalog + cart + payments)", "error");
  s.step({
    title: "Sale day: copy the whole thing",
    narrative: "Only browsing is busy, but you can only scale the app as a whole: **4 copies of everything**, payments code included.",
    insight: "You pay for capacity you don't need, and every copy opens connections to the one shared database.",
    code: "scale",
    active: ["catalog", "catalogDb"],
  });
  return s.steps;
}

export const microservices: PatternDefinition = {
  id: "microservices",
  name: "Monolith vs Microservices",
  category: "architecture",
  tagline: "Small services that deploy, fail and scale on their own",
  intent: "Split an app by business area into services that each own their data, so they can be deployed, scaled and broken independently.",
  controls: [
    { type: "toggle", key: "crash", label: "Payments crashes", icon: "power" },
    { type: "toggle", key: "sale", label: "Sale day: scale catalog only", icon: "trending" },
  ],
  defaultConfig: { crash: false, sale: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[6, 40], [30, 40], [58, 12], [58, 40], [58, 68], [88, 12], [88, 40], [88, 68]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [2, 5], [3, 6], [4, 7]],
  },
  snippets: () => import("./snippets/microservices"),
  anti: {
    title: "One big monolith",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Several teams keep stepping on each other in one codebase and deploys queue up.",
      "Parts of the app have very different load (browsing vs payments) and you want to scale them separately.",
      "One area needs to fail, change or deploy without risking the rest (payments, search).",
    ],
    avoidWhen: [
      "A small team or a new product: start with a **well-structured monolith** (clear modules), and split later if you need to.",
      "You don't have the ops basics yet: CI/CD per service, logging, tracing, monitoring. Microservices multiply all of it.",
      "Your features need lots of data from each other in one transaction: you'll end up with slow chatty calls and sagas.",
      "Splitting only because it's fashionable: network calls are slower and flakier than function calls.",
    ],
    related: [
      { id: "apiGateway", note: "The single front door that routes each path to the right service." },
      { id: "saga", note: "No shared database means no shared transaction. Sagas coordinate multi-service changes." },
      { id: "circuitBreaker", note: "Stops a crashed service from making its callers hang." },
      { id: "pubSub", note: "Services often talk through events instead of direct calls, to stay loosely coupled." },
    ],
  },
  interview: {
    pitch:
      "A monolith is one codebase, one deploy and usually one database. Microservices split the app by business area, like catalog, cart and payments, and each service **owns its own data** and is deployed on its own. That gives independent deploys, failure isolation and per-service scaling. The cost is real: network calls instead of function calls, no cross-service transactions, and much more to operate. So for a small team I'd start with a modular monolith and split out services when there's a clear reason.",
    followUps: [
      {
        level: "beginner",
        q: "Is a monolith a bad thing?",
        a: "No. It's one app that is built and released as a whole. It's easy to run, test and debug, and many large companies started that way. It becomes a problem when many teams have to wait for each other to release.",
      },
      {
        level: "experienced",
        q: "How do services keep data consistent without a shared database?",
        a: "Each owns its data; others ask through its API or listen to its events. Cross-service changes use **sagas** with compensating steps, and you accept eventual consistency.",
      },
      {
        level: "experienced",
        q: "How do services find and talk to each other?",
        a: "Synchronous HTTP/gRPC through service discovery (Kubernetes DNS, Consul), or async via a broker (Kafka, SQS). Add timeouts, retries and circuit breakers to every call.",
      },
      {
        level: "experienced",
        q: "How do you debug a request that crosses five services?",
        a: "Distributed tracing (OpenTelemetry, Jaeger, Datadog) with a trace id passed through every call, plus centralised logs that include that id.",
      },
      {
        level: "senior",
        q: "When would you NOT use microservices?",
        a: "Small team, early product, unclear boundaries. A modular monolith is faster to build and debug. Split when teams block each other or one part needs different scaling or reliability.",
      },
    ],
    tradeoffs: [
      "Independent deploys and scaling vs more moving parts to build, deploy and monitor.",
      "Failure isolation vs new failure modes: network timeouts, partial failures, version mismatches.",
      "Clear ownership per team vs no joins or transactions across services.",
    ],
    numbers: [
      "Function call: nanoseconds. Network call inside a data centre: ~0.5–1 ms, more with retries",
      "\"Two-pizza team\" (~6–10 people) per service is a common rule of thumb",
      "Healthy setups deploy each service many times a day",
    ],
  },
  refactor: [
    {
      title: "Put a gateway in front",
      narrative: "Shoppers now talk to a gateway. For now it sends everything to the old app.",
      insight: "With a gateway in place, you can move routes to new services one at a time without users noticing.",
      code: "gateway",
      cut: ["users-app"],
      add: ["gw"],
      wire: ["users-gw", "gw-catalog"],
    },
    {
      title: "Carve out payments",
      narrative: "Move payments into its own service with its own database. The gateway sends `/payments` there.",
      insight: "Start with the part that most needs to be isolated or scaled differently.",
      code: "isolate",
      add: ["pay", "payDb"],
      wire: ["gw-pay", "pay-payDb"],
    },
    {
      title: "Carve out cart",
      narrative: "Cart gets its own service and its own Redis. The gateway sends `/cart` there.",
      insight: "Each service owns its data, so cart's tables leave the shared database.",
      code: "owns",
      add: ["cart", "cartDb"],
      wire: ["gw-cart", "cart-cartDb"],
    },
    {
      title: "What's left is catalog",
      narrative: "The old app now only serves products, so it becomes the catalog service, and it can scale on its own.",
      insight: "Shrinking a monolith step by step (the *strangler fig*) is safer than a big rewrite.",
      code: "scale",
      add: ["catalog", "catalogDb"],
    },
  ],
};
