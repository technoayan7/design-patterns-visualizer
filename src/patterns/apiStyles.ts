import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

const STYLES = ["rest", "graphql", "grpc"] as const;
type Style = (typeof STYLES)[number];

const API: Record<Style, { caption: string; title: string; speaks: string }> = {
  rest: { caption: "set meals", title: "REST API", speaks: "JSON over HTTP" },
  graphql: { caption: "build your own plate", title: "GraphQL server", speaks: "a query, JSON back" },
  grpc: { caption: "direct line", title: "gRPC gateway", speaks: "small binary" },
};

function build(config: PatternConfig): SimStep[] {
  const style: Style = readString(config, "style", STYLES, "rest");
  const change = readBool(config, "change");
  const broken = readBool(config, "broken");
  const s = new Scene();
  const show = (trips: number, ms: number, kb: string, bar: number, tone: Tone = "accent") => {
    s.metric("requests from the phone", trips, { tone: trips > 1 ? "warning" : "accent" });
    s.metric("waiting time", `${ms} ms`, { tone: ms > 100 ? "warning" : "success", bar: ms / 300 });
    s.metric("data received", kb, { tone, bar });
  };

  s.infra("phone", 0, 0, { caption: "phone app", title: "Maya's order", icon: "phone", props: [{ key: "status", value: "?" }, { key: "items", value: "?" }, { key: "driver", value: "?" }] });
  s.infra("api", 0, 0, { caption: API[style].caption, title: API[style].title, icon: "door", status: "up", props: [{ key: "speaks", value: API[style].speaks }] });
  s.infra("orders", 0, 0, { caption: "service", title: "Orders", icon: "cart", status: "up", props: [{ key: "order 42", value: "30 fields" }] });
  s.infra("items", 0, 0, { caption: "service", title: "Menu", icon: "book", status: "up", props: [{ key: "dishes", value: "names, photos" }] });
  s.infra("drivers", 0, 0, { caption: "service", title: "Drivers", icon: "bike", status: "up", props: [{ key: "driver 7", value: "Sam, on a bike" }] });
  s.group("kitchen", { title: "The kitchen", members: ["orders", "items", "drivers"], icon: "server" });
  s.edge("phone-api", "phone", "api", { label: "100 ms there and back" });
  for (const id of ["orders", "items", "drivers"]) s.edge(`api-${id}`, "api", id);

  show(0, 0, "0 KB", 0);
  s.mem("the screen needs", "status, 3 dish names, driver · 1 KB", "ref");
  s.step({
    title: "One screen, three kinds of data",
    narrative: "Maya's phone wants to show her order: its **status**, the **names** of three dishes, and where the **driver** is. That is about 1 KB, and it lives in three services.",
    insight: "The question is how the phone should ask. **REST** offers set meals, **GraphQL** lets you build your own plate, **gRPC** is a direct line to the kitchen.",
    code: "need",
    active: ["phone", "orders", "items", "drivers"],
  });

  if (style === "rest") rest(s, show, broken);
  else if (style === "graphql") graphql(s, show, broken);
  else grpc(s, show, broken);

  if (change) evolve(s, style);

  s.mem("REST", "3 requests, 9 KB, easy to cache", "ref").mem("GraphQL", "1 trip, 1 KB, harder to cache", "ref").mem("gRPC", "1 trip, 0.4 KB, not for browsers alone", "ref");
  s.step({
    title: "Which one should you pick?",
    narrative: "**REST** for public APIs and simple apps. **GraphQL** when many different screens need different pieces. **gRPC** between your own services.",
    insight: "You can mix them. A common setup is REST or GraphQL for phones and browsers, and gRPC behind the door.",
    code: "choose",
    active: ["phone", "api", "orders", "items", "drivers"],
  });
  return s.steps;
}

type Show = (trips: number, ms: number, kb: string, bar: number, tone?: Tone) => void;

function rest(s: Scene, show: Show, broken: boolean) {
  show(1, 100, "3 KB", 0.33);
  s.prop("phone", "status", "on the way", "success");
  s.step({
    title: "Ask for the order",
    narrative: "Each thing has its own address. The phone asks for `/orders/42` and gets the **whole order**, 3 KB with 30 fields. It needed one of them.",
    insight: "Like a set meal: easy to order, but you get everything that belongs to it. This is called **over-fetching**.",
    code: "order",
    active: ["phone", "api", "orders"],
    packet: { edge: "phone-api", label: "GET /orders/42" },
    traffic: [
      { edge: "api-orders", label: "order 42", delay: 0.4 },
      { edge: "phone-api", label: "3 KB", tone: "success", reverse: true, delay: 1 },
    ],
  });

  if (broken) s.patchInfra("drivers", { status: "down" });
  show(3, 200, broken ? "7 KB" : "9 KB", broken ? 0.78 : 1, "warning");
  s.prop("phone", "items", "3 dishes", "success").prop("phone", "driver", broken ? "not available" : "Sam, 5 min", broken ? "danger" : "success");
  s.step({
    title: broken ? "Two more requests, and one fails" : "Two more requests",
    narrative: broken
      ? "The order only holds ids. So the phone also asks for the dishes and the driver. The driver service is **down** and that request gets a **503**. The other two are fine."
      : "The order only holds ids. So the phone also asks for the **dishes** (4 KB) and the **driver** (2 KB). Both go out together, but only after the first answer.",
    insight: broken
      ? "Each request has its own status code. The app can show the order and say *driver not available*. That's easy to handle, and easy to see in your monitoring."
      : "Two rounds of 100 ms. On a slow phone network, each extra round is what people feel.",
    code: broken ? "fail" : "more",
    active: ["phone", "api", "items", "drivers"],
    packet: { edge: "phone-api", label: "2 more requests" },
    traffic: [
      { edge: "api-items", label: "dishes", delay: 0.4 },
      { edge: "api-drivers", label: "driver 7", tone: broken ? "danger" : "accent", delay: 0.4 },
      { edge: "phone-api", label: broken ? "200 and 503" : "4 KB + 2 KB", tone: broken ? "danger" : "success", reverse: true, delay: 1 },
    ],
  });

  s.mem("used", `1 of ${broken ? 7 : 9} KB`, "value");
  s.metric("used by the screen", broken ? "1 of 7 KB" : "1 of 9 KB", { tone: "warning", bar: 0.13 });
  s.step({
    title: "Most of it is thrown away",
    narrative: `The phone got **${broken ? 7 : 9} KB** and shows about **1 KB** of it. The rest is data for other screens: tax numbers, photos, old addresses.`,
    insight: "On fast Wi-Fi nobody cares. In a list with 50 orders on a train, everybody does.",
    code: "waste",
    active: ["phone"],
  });

  s.prop("api", "keeps", "copies by address", "success");
  s.step({
    title: "The big plus: any cache understands it",
    narrative: "Maya opens the screen again. The phone sends *I have version \"a1\"*. The API answers **304 Not Modified**, with an empty body. Nothing has to be sent again.",
    insight: "The address says what you want, and `GET` promises that nothing changes. So browsers, CDNs and proxies can keep copies, without extra work.",
    code: "cache",
    active: ["phone", "api"],
    packet: { edge: "phone-api", label: "still version a1?" },
    traffic: [{ edge: "phone-api", label: "304, still good", tone: "success", reverse: true, delay: 0.6 }],
  });

  show(1, 100, "1 KB", 0.11, "success");
  s.metric("used by the screen", "1 of 1 KB", { tone: "success", bar: 1 });
  s.mem("used", "1 of 1 KB", "new");
  s.step({
    title: "One address for the whole screen",
    narrative: "If one screen matters a lot, give it its own answer: `/order-screen/42`. The API collects the three parts itself and sends only what's needed.",
    insight: "This is often done in a **BFF**, a small backend for one app. It works well for a few screens, and gets messy with fifty.",
    code: "include",
    active: ["phone", "api", "orders", "items", "drivers"],
    packet: { edge: "phone-api", label: "/order-screen/42" },
    traffic: [
      ...["orders", "items", "drivers"].map((id) => ({ edge: `api-${id}`, label: "part", tone: (broken && id === "drivers" ? "danger" : "accent") as Tone, delay: 0.4 })),
      { edge: "phone-api", label: "1 KB", tone: "success", reverse: true, delay: 1 },
    ],
  });
}

function graphql(s: Scene, show: Show, broken: boolean) {
  show(1, 100, "0 KB", 0);
  s.mem("query", "order(id: 42) { status dishes { name } driver { name eta } }", "new");
  s.step({
    title: "Write down exactly what you want",
    narrative: "There is only **one address**: `/graphql`. The phone sends a **query**, a list of the fields it needs: the status, each dish's name, the driver's name and time.",
    insight: "Like building your own plate. The phone decides what goes on it, and nobody has to write a new endpoint.",
    code: "query",
    active: ["phone", "api"],
    packet: { edge: "phone-api", label: "POST /graphql" },
  });

  s.metric("calls in the kitchen", "5", { tone: "warning" });
  s.step({
    title: "The server fills in each field",
    narrative: "Each field has a small function, a **resolver**, that knows where to get it. One call goes to orders, one to drivers, and **three to the menu**, one for each dish.",
    insight: "That's the **N+1 problem**: one call for the list, then one more for each thing in it. With 100 dishes, that's 100 calls.",
    code: "resolve",
    active: ["api", "orders", "items", "drivers"],
    packet: { edge: "api-orders", label: "order 42" },
    traffic: [
      { edge: "api-drivers", label: "driver 7", delay: 0.4 },
      { edge: "api-items", label: "dish 1", tone: "warning", delay: 0.4 },
      { edge: "api-items", label: "dish 2", tone: "warning", delay: 0.7 },
      { edge: "api-items", label: "dish 3", tone: "warning", delay: 1 },
    ],
  });

  s.metric("calls in the kitchen", "3", { tone: "success" });
  s.step({
    title: "Collect first, then ask once",
    narrative: "A **data loader** waits a tiny moment, collects all the dish ids, and asks the menu **once**: *give me 1, 2 and 3*. Five calls become three.",
    insight: "The same trick helps with any database or API. In GraphQL you need it from the first day.",
    code: "batch",
    active: ["api", "items"],
    packet: { edge: "api-items", label: "dishes 1, 2, 3" },
    traffic: [{ edge: "api-items", label: "3 names", tone: "success", reverse: true, delay: 0.7 }],
  });

  if (broken) s.patchInfra("drivers", { status: "down" });
  show(1, 100, "1 KB", 0.11, "success");
  s.prop("phone", "status", "on the way", "success").prop("phone", "items", "3 dishes", "success").prop("phone", "driver", broken ? "not available" : "Sam, 5 min", broken ? "danger" : "success");
  s.mem("answer", broken ? "data + errors, status 200" : "same shape as the query", "new");
  s.step({
    title: broken ? "Half an answer, and an error list" : "The answer has the same shape",
    narrative: broken
      ? "The driver service is **down**. The answer still comes, usually with status **200**: the order and dishes under `data`, `driver: null`, and the problem in a list called `errors`."
      : "One trip, **1 KB**, nothing extra. The answer looks just like the query, with the values filled in.",
    insight: broken
      ? "A dashboard that only counts 5xx codes sees nothing wrong here. Watch the `errors` list too."
      : "Another screen can ask for other fields tomorrow, and the backend team doesn't have to do anything.",
    code: broken ? "fail" : "shape",
    active: broken ? ["phone", "api", "drivers"] : ["phone", "api"],
    packet: { edge: "phone-api", label: broken ? "1 KB + errors" : "1 KB", tone: broken ? "warning" : "success", reverse: true },
    traffic: broken ? [{ edge: "api-drivers", label: "driver 7?", tone: "danger" }] : [],
  });

  s.prop("api", "max. cost", "1,000 points", "warning");
  s.step({
    title: "The price: caching and limits",
    narrative: "Every query goes to the **same address**, mostly by `POST`, so a CDN can't tell them apart. And somebody could ask for *all orders of all users of all orders…*",
    insight: "So you add things that REST gets almost for free: a cache inside the app, saved queries that have a name, and a **limit** on how big a query may be.",
    code: "limit",
    active: ["phone", "api"],
    packet: { edge: "phone-api", label: "a huge query", tone: "danger" },
    traffic: [{ edge: "phone-api", label: "too expensive", tone: "danger", reverse: true, delay: 0.6 }],
  });
}

function grpc(s: Scene, show: Show, broken: boolean) {
  s.mem("order.proto", "the contract, shared by both sides", "new");
  s.step({
    title: "First, agree on a contract",
    narrative: "A small file, `order.proto`, lists the calls and the messages. A tool turns it into ready-made code for each language. Calling the server then looks like calling a **normal function**.",
    insight: "Both sides use the same file. A typo in a field name is found when you build, not by a user.",
    code: "proto",
    active: ["phone", "api"],
  });

  show(1, 100, "0 KB", 0);
  s.metric("calls in the kitchen", "3", { tone: "success" });
  if (broken) s.patchInfra("drivers", { status: "down" });
  s.step({
    title: broken ? "Three calls, and one gets no answer" : "Three calls at the same time",
    narrative: broken
      ? "The phone calls `GetOrderScreen(42)`. The gateway asks all three services at once. The driver service is **down**, so that call ends with the status `UNAVAILABLE`."
      : "The phone calls `GetOrderScreen(42)`. The gateway asks all three services **at once**, over connections that are already open.",
    insight: broken
      ? "gRPC has its own small set of status codes. Each call also carries a **deadline**, such as 200 ms, so nobody waits forever for a dead service."
      : "gRPC runs on **HTTP/2**, where many calls share one connection. That makes it a good fit for services that talk all day.",
    code: broken ? "fail" : "call",
    active: ["phone", "api", "orders", "items", "drivers"],
    packet: { edge: "phone-api", label: "GetOrderScreen(42)" },
    traffic: [
      { edge: "api-orders", label: "GetOrder", delay: 0.4 },
      { edge: "api-items", label: "GetDishes", delay: 0.4 },
      { edge: "api-drivers", label: "GetDriver", tone: broken ? "danger" : "accent", delay: 0.4 },
    ],
  });

  show(1, 100, "0.4 KB", 0.05, "success");
  s.prop("phone", "status", "on the way", "success").prop("phone", "items", "3 dishes", "success").prop("phone", "driver", broken ? "not available" : "Sam, 5 min", broken ? "danger" : "success");
  s.step({
    title: "Small, packed messages",
    narrative: "JSON writes the field names every time: `\"status\": \"on the way\"`. gRPC sends a **number** for the field and then the value, packed as bytes. The same screen takes **0.4 KB** instead of 1.",
    insight: "Both sides have the contract, so they know that field 1 is the status. This format is called **Protocol Buffers**.",
    code: "binary",
    active: ["phone", "api"],
    packet: { edge: "phone-api", label: "0.4 KB of bytes", tone: "success", reverse: true },
  });

  if (broken) {
    s.patchInfra("drivers", { status: "up" });
    s.mem("driver service", "back again", "new");
  }
  s.prop("phone", "driver", "Sam, 2 min", "success");
  s.metric("requests from the phone", "1, still open", { tone: "accent" });
  s.step({
    title: "One call, many answers",
    narrative: `${broken ? "The driver service is back. " : ""}The phone calls \`WatchDriver(7)\` **once** and the line stays open. Each time Sam moves, the server sends a new position.`,
    insight: "This is **streaming**. It can also go the other way, or both ways at once. With plain REST you'd have to ask again and again.",
    code: "stream",
    active: ["phone", "api", "drivers"],
    packet: { edge: "phone-api", label: "WatchDriver(7)" },
    traffic: [
      { edge: "api-drivers", label: "5 min", tone: "success", reverse: true, delay: 0.3 },
      { edge: "phone-api", label: "5 min", tone: "success", reverse: true, delay: 0.5 },
      { edge: "api-drivers", label: "2 min", tone: "success", reverse: true, delay: 0.8 },
      { edge: "phone-api", label: "2 min", tone: "success", reverse: true, delay: 1 },
    ],
  });

  s.infra("web", 0, 0, { caption: "browser", title: "The website", icon: "globe", props: [{ key: "speaks gRPC", value: "no", tone: "danger" }] });
  s.edge("web-api", "web", "api");
  s.step({
    title: "The price: browsers can't join in",
    narrative: "A web page can't speak plain gRPC. It needs a **translator** in between, such as gRPC-Web. You also can't just read a message or test a call in the address bar.",
    insight: "That's why gRPC is mostly used **between** services and in phone apps, and rarely for a public API.",
    code: "browser",
    active: ["web", "api"],
    packet: { edge: "web-api", label: "plain gRPC?", tone: "danger" },
    traffic: [{ edge: "web-api", label: "use gRPC-Web", tone: "warning", reverse: true, delay: 0.6 }],
  });
}

function evolve(s: Scene, style: Style) {
  const text = {
    rest: {
      narrative: "The team wants `eta` to become `arrives_at`. It **adds** the new field and keeps the old one. A new version, `/v2/orders`, comes only when something must really break.",
      insight: "Adding is safe, because old apps ignore fields they don't know. Removing or renaming is what breaks them.",
      label: "eta + arrives_at",
    },
    graphql: {
      narrative: "The team wants `eta` to become `arrivesAt`. It adds the new field and marks the old one `@deprecated`. There is no `/v2`. The server can **see which apps** still ask for `eta`.",
      insight: "Every client names its fields, so you know exactly when nobody uses the old one any more. Then you can remove it.",
      label: "eta is old",
    },
    grpc: {
      narrative: "The team wants `eta` to become `arrives_at`. In the message only the **number** counts, so the new field gets a **new number**. When the old field goes one day, its number is marked `reserved`.",
      insight: "Old and new programs can talk to each other, because both skip numbers they don't know. Using a number twice would mix up the data.",
      label: "field 5 is new",
    },
  }[style];
  s.infra("old", 0, 0, { caption: "phone app from last year", title: "Old app", icon: "phone", props: [{ key: "reads", value: "eta" }, { key: "works", value: "yes", tone: "success" }] });
  s.edge("old-api", "old", "api");
  s.mem("new field", "added, old one kept", "new");
  s.step({
    title: "Change a field, keep old apps alive",
    narrative: text.narrative,
    insight: text.insight,
    code: "evolve",
    active: ["old", "phone", "api"],
    packet: { edge: "old-api", label: text.label, tone: "success", reverse: true },
    traffic: [{ edge: "phone-api", label: text.label, tone: "success", reverse: true, delay: 0.3 }],
  });
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("phone", 0, 0, { caption: "phone app", title: "Maya's order", icon: "phone", props: [{ key: "status", value: "?" }, { key: "driver", value: "?" }] });
  s.infra("screen", 0, 0, { caption: "endpoint, made in March", title: "/getOrderScreen", icon: "code", props: [{ key: "order is", value: "order_id" }] });
  s.edge("phone-screen", "phone", "screen", { variant: "chaos" });
  s.metric("endpoints", "1").metric("ways to say \"order\"", "1");
  s.mem("written contract", "none", "error");
  s.prop("phone", "status", "on the way", "success");
  s.step({
    title: "Just add an endpoint",
    narrative: "The phone needs a screen, so somebody writes `/getOrderScreen`. There are no rules and no description. It works on the same day.",
    insight: "For one app and one developer, that's fine. The trouble starts with the second one.",
    code: "first",
    active: ["phone", "screen"],
    packet: { edge: "phone-screen", label: "order_id=42" },
    traffic: [{ edge: "phone-screen", label: "the order", tone: "success", reverse: true, delay: 0.6 }],
  });
  s.infra("info", 0, 0, { caption: "endpoint, made in June", title: "/orderInfo2", icon: "code", props: [{ key: "order is", value: "orderNo", tone: "warning" }] });
  s.infra("driver", 0, 0, { caption: "endpoint, made in July", title: "/driver_new", icon: "code", props: [{ key: "order is", value: "oid", tone: "warning" }] });
  s.edge("phone-info", "phone", "info", { variant: "chaos" }).edge("phone-driver", "phone", "driver", { variant: "chaos" });
  s.metric("endpoints", "3", { tone: "warning" }).metric("ways to say \"order\"", "3", { tone: "warning" });
  s.step({
    title: "Everyone has their own idea",
    narrative: "Two more people add endpoints. The same number is called `order_id`, `orderNo` and `oid`. One takes `POST`, one takes `GET`, and one wants XML.",
    insight: "Nobody can guess how a call works. You have to ask, or read the code.",
    code: "names",
    active: ["phone", "screen", "info", "driver"],
    packet: { edge: "phone-screen", label: "order_id=42" },
    traffic: [
      { edge: "phone-info", label: "orderNo=42", tone: "warning", delay: 0.2 },
      { edge: "phone-driver", label: "oid=42", tone: "warning", delay: 0.4 },
    ],
  });
  s.prop("phone", "driver", "empty, no reason", "danger");
  s.mem("dashboard", "all green", "error");
  s.step({
    title: "\"200 OK\", but it's an error",
    narrative: "The driver lookup fails. The endpoint answers **200** with `{\"ok\": false}` inside. The app doesn't know about that, and shows an empty box.",
    insight: "The dashboard counts status codes, so it stays green while users see nothing.",
    code: "status",
    active: ["phone", "driver"],
    packet: { edge: "phone-driver", label: "driver?" },
    traffic: [{ edge: "phone-driver", label: "200, ok: false", tone: "danger", reverse: true, delay: 0.6 }],
  });
  s.prop("screen", "status is now", "state", "danger");
  s.patchInfra("phone", { status: "down" });
  s.prop("phone", "status", "app crashed", "danger");
  s.metric("apps that crash", "30%", { tone: "danger", bar: 0.3 });
  s.step({
    title: "One small rename, and phones crash",
    narrative: "Somebody renames `status` to `state` to tidy up. The website is changed on the same day. But **30% of the phones** still have last month's app, and it **crashes**.",
    insight: "You can't update other people's phones. Without a contract, nobody even knew that the app used this field.",
    code: "rename",
    active: ["phone", "screen"],
    packet: { edge: "phone-screen", label: "state: on the way", tone: "danger", reverse: true },
  });
  s.metric("endpoints", "60", { tone: "danger", bar: 1 });
  s.mem("safe to delete", "nobody knows", "error");
  s.step({
    title: "60 endpoints, and nobody dares to touch them",
    narrative: "Two years later there are **60** of them. `/orderInfo3` exists because nobody wanted to change `/orderInfo2`. New people need weeks to find their way.",
    insight: "Which style you pick matters less than having **one set of rules** that everyone can read and tools can check.",
    code: "sprawl",
    active: ["screen", "info", "driver"],
  });
  return s.steps;
}

export const apiStyles: PatternDefinition = {
  ...lessonInfo("apiStyles"),
  intent: "Three ways for programs to ask each other for data. They differ in who decides what comes back, how it's packed, and how easy it is to keep copies.",
  controls: [
    {
      type: "select",
      key: "style",
      label: "Ask with",
      options: [
        { value: "rest", label: "REST", icon: "folder" },
        { value: "graphql", label: "GraphQL", icon: "search" },
        { value: "grpc", label: "gRPC", icon: "zap" },
      ],
    },
    { type: "toggle", key: "broken", label: "Drivers down", icon: "power" },
    { type: "toggle", key: "change", label: "Rename a field", icon: "tool" },
  ],
  defaultConfig: { style: "rest", broken: false, change: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/apiStyles"),
  anti: { title: "Endpoints without any rules", build: buildAnti },
  guide: {
    useWhen: [
      "**REST**: public APIs, simple create-read-update-delete apps, and anything that should be cached by a CDN.",
      "**GraphQL**: many screens or several apps that each need different pieces of the same data.",
      "**gRPC**: calls between your own services, where speed, streaming and a strict contract matter.",
    ],
    avoidWhen: [
      "**GraphQL** for a small app with a few screens. You pay for resolvers, loaders and query limits, and gain little.",
      "**gRPC** for an API that strangers call from a browser or with `curl`.",
      "**REST** with a new endpoint for each screen. When you have dozens of those, GraphQL or a BFF is cleaner.",
    ],
    related: [
      { id: "apiGateway", note: "One front door that can take REST from outside and speak gRPC to the services inside." },
      { id: "realtime", note: "More ways for a server to send news: long polling, SSE and WebSockets." },
      { id: "microservices", note: "More services mean more calls between them. That's where gRPC is used most." },
    ],
  },
  interview: {
    pitch:
      "**REST** gives each thing an address and uses plain HTTP. It's simple, and every cache understands it, but a screen may need several trips and gets fields it doesn't use. **GraphQL** has one address, and the client lists the fields it wants. That's one trip with nothing extra, but caching and protecting the server are harder. **gRPC** uses a shared contract and small binary messages over HTTP/2, with streaming. I'd use REST for a public API, GraphQL for many different screens, and gRPC between services.",
    followUps: [
      {
        level: "beginner",
        q: "What do GET, POST, PUT, PATCH and DELETE mean?",
        a: "**GET** reads and changes nothing. **POST** creates something or starts an action. **PUT** replaces a thing with what you send. **PATCH** changes a part of it. **DELETE** removes it. Repeating a GET, PUT or DELETE is safe. Repeating a POST may create a second order.",
      },
      {
        level: "beginner",
        q: "What are over-fetching and under-fetching?",
        a: "**Over-fetching**: you get more than you need, such as 30 fields when you show one. **Under-fetching**: you get too little, so you have to ask again. A fixed REST answer often has both problems. In GraphQL the client picks the fields.",
      },
      {
        level: "experienced",
        q: "What is the N+1 problem in GraphQL, and how do you fix it?",
        a: "You load a list with **one** call, and then each item in it makes its **own** call: 100 items, 101 calls. Use a **data loader**: it collects the ids for a moment and makes one call for all of them. ORMs have the same problem, and the fix is the same idea.",
      },
      {
        level: "experienced",
        q: "How are errors reported in the three styles?",
        a: "**REST** uses HTTP status codes, with details in the body. **GraphQL** often answers 200 and puts problems into an `errors` list, next to the parts that worked. **gRPC** has its own codes, such as `NOT_FOUND`, `UNAVAILABLE` and `DEADLINE_EXCEEDED`. Make sure your monitoring understands the one you use.",
      },
      {
        level: "experienced",
        q: "How do you change an API without breaking old apps?",
        a: "**Only add.** New fields and new endpoints are safe. Never rename or remove something that is still in use. REST gets a `/v2` for real breaks. GraphQL marks fields as `@deprecated`. In gRPC you give new fields new numbers and never use an old number again.",
      },
      {
        level: "senior",
        q: "Your public GraphQL API gets slow, and one client is the reason. What do you do?",
        a: "Counting requests doesn't help, because one query can be a thousand times bigger than another. Give each query a **cost** before it runs, and limit cost per client. Also limit depth and page size. For your own apps, allow only **saved queries** that you know, so nobody can send a new one. Then look at the slow resolvers with tracing.",
      },
      {
        level: "senior",
        q: "You put gRPC services behind a load balancer, and one server gets all the work. Why?",
        a: "gRPC keeps **one long HTTP/2 connection** and sends all calls through it. A balancer that only picks a server for each new **connection** picks once and never again. Use one that understands HTTP/2 and shares out each **call**, or let the client spread its calls over all servers. A service mesh does this too.",
      },
    ],
    tradeoffs: [
      "REST is easy to cache and to test, but a screen may need several trips and receives fields it never shows.",
      "GraphQL gives each screen exactly its data, but caching, limits and finding slow queries become your job.",
      "gRPC is small, fast and strict, but people can't read its messages, and browsers need a translator.",
    ],
    numbers: [
      "Phone network: about 50–150 ms for one trip, so saving trips often matters more than saving bytes",
      "Protocol Buffers are often a half to a third of the size of the same JSON; with gzip the gap gets smaller",
    ],
  },
  refactor: [
    {
      title: "One door with one set of rules",
      narrative: "All the odd endpoints go away. One API takes their place, with a written contract that tools can check.",
      insight: "Now there is one place to learn, to test and to protect.",
      code: "need",
      cut: ["screen", "info", "driver"],
      add: ["phone", "api"],
      wire: ["phone-api"],
    },
    {
      title: "Name things, not actions",
      narrative: "Instead of `/getOrderScreen` there is `/orders/42`. The method says what to do, and the address says with what.",
      insight: "Once you know one address, you can guess the next.",
      code: "order",
      add: ["orders", "kitchen"],
      wire: ["api-orders"],
    },
    {
      title: "Use honest status codes",
      narrative: "Dishes and drivers have their own addresses. A broken driver service gives a **503**, not a 200 with a surprise inside.",
      insight: "Apps, caches and dashboards all understand these codes already.",
      code: "fail",
      add: ["items", "drivers"],
      wire: ["api-items", "api-drivers"],
    },
    {
      title: "Only add, never rename",
      narrative: "New fields come next to the old ones. An old one goes away when nobody uses it any more.",
      insight: "Last year's app keeps working.",
      code: "evolve",
    },
  ],
};
