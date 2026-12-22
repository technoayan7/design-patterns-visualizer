import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function users(s: Scene) {
  s.infra("mumbai", 0, 0, { caption: "users · India", title: "Mumbai", icon: "users", props: [{ key: "page load", value: "—" }] });
  s.infra("london", 0, 0, { caption: "users · UK", title: "London", icon: "users", props: [{ key: "page load", value: "—" }] });
}

function origin(s: Scene, caption = "origin · Virginia") {
  s.infra("origin", 0, 0, {
    caption,
    title: "www.shop.com",
    icon: "server",
    status: "up",
    props: [{ key: "requests", value: "0" }],
    load: 0.1,
  });
}

function build(config: PatternConfig): SimStep[] {
  const deploy = readBool(config, "deploy");
  const personal = readBool(config, "personal");
  const s = new Scene();
  let originHits = 0;
  let total = 0;
  const show = (lastMs: number) => {
    s.prop("origin", "requests", originHits, "accent").patchInfra("origin", { load: Math.min(0.9, 0.1 + originHits * 0.08) });
    const ratio = total ? (total - originHits) / total : 0;
    s.metric("last load time", `${lastMs} ms`, { tone: lastMs > 100 ? "warning" : "success", bar: Math.min(1, lastMs / 300) });
    s.metric("cache hit ratio", `${Math.round(ratio * 100)}%`, { tone: ratio > 0.7 ? "success" : "accent", bar: ratio });
    s.metric("origin requests", `${originHits} of ${total}`, { tone: originHits / Math.max(1, total) > 0.5 ? "warning" : "success" });
  };

  users(s);
  for (const [id, city] of [["edgeMum", "Mumbai"], ["edgeLon", "London"]] as const) {
    s.infra(id, 0, 0, { caption: `cdn edge · ${city}`, title: `${city} PoP`, icon: "globe", props: [{ key: "cached", value: "nothing yet" }] });
  }
  s.group("cdn", { title: "CDN: copies near users", members: ["edgeMum", "edgeLon"], icon: "network" });
  origin(s);
  s.edge("mumbai-edgeMum", "mumbai", "edgeMum", { label: "~10 ms" });
  s.edge("london-edgeLon", "london", "edgeLon", { label: "~10 ms" });
  s.edge("edgeMum-origin", "edgeMum", "origin", { label: "~250 ms" });
  s.edge("edgeLon-origin", "edgeLon", "origin", { label: "~80 ms" });

  s.mem("file", "/app.3f9c.js · 400 KB", "ref");
  s.mem("Cache-Control", "public, max-age=31536000, immutable", "ref");
  s.step({
    title: "Origin in Virginia, users far away",
    narrative: "The shop's server (the **origin**) is in Virginia. Users in Mumbai and London are thousands of km away. A CDN puts **edge servers** (PoPs) in their cities.",
    insight: "Light in fibre needs ~250 ms for a round trip Mumbai ↔ Virginia, and no code change makes physics faster.",
    code: "origin",
    active: ["origin", "edgeMum", "edgeLon"],
  });

  total++;
  s.step({
    title: "First Mumbai user: MISS at the edge",
    narrative: "The first Mumbai visitor asks for `/app.3f9c.js`. The browser reaches the **Mumbai edge** (DNS points it to the nearest one), which has no copy yet.",
    insight: "A cache always starts cold; the first request pays the full price.",
    code: "miss",
    active: ["mumbai", "edgeMum"],
    packet: { edge: "mumbai-edgeMum", label: "GET /app.3f9c.js" },
  });

  originHits++;
  s.prop("mumbai", "page load", "260 ms", "warning");
  show(260);
  s.step({
    title: "The edge fetches from the origin",
    narrative: "The edge downloads the file from Virginia, **~250 ms** away, and passes it on. Response header: `X-Cache: MISS`.",
    insight: "Exactly the slow trip the CDN exists to avoid, but it happens only once per edge.",
    code: "fetch",
    active: ["edgeMum", "origin"],
    packet: { edge: "edgeMum-origin", label: "GET /app.3f9c.js" },
    traffic: [
      { edge: "edgeMum-origin", label: "200 · 400 KB", tone: "success", reverse: true, delay: 0.5 },
      { edge: "mumbai-edgeMum", label: "X-Cache: MISS", tone: "warning", reverse: true, delay: 0.9 },
    ],
  });

  s.prop("edgeMum", "cached", "app.3f9c.js · 1 year", "success");
  s.mem("edge Mumbai", "app.3f9c.js (age 0 s)", "new");
  s.step({
    title: "The edge keeps a copy",
    narrative: "`Cache-Control: max-age=31536000` tells the edge it may keep this file for **a year**. It stores it on its local disk.",
    insight: "The origin decides how long copies may live; the CDN just follows the header.",
    code: "store",
    active: ["edgeMum"],
  });

  total += 4;
  s.prop("mumbai", "page load", "10 ms", "success");
  s.mem("edge Mumbai", "app.3f9c.js (age 42 s)", "value");
  show(10);
  s.step({
    title: "Next Mumbai users: HIT in ~10 ms",
    narrative: "Four more people in Mumbai load the page. The edge answers from its copy: `X-Cache: HIT`, **~10 ms**. Virginia isn't even asked.",
    insight: "25× faster for users, and zero extra work for the origin.",
    code: "hit",
    active: ["mumbai", "edgeMum"],
    packet: { edge: "mumbai-edgeMum", label: "X-Cache: HIT", tone: "success", reverse: true },
    traffic: [0.2, 0.4, 0.6].map((delay) => ({ edge: "mumbai-edgeMum", label: "HIT", tone: "success" as const, reverse: true, delay })),
  });

  total += 5;
  originHits++;
  s.prop("london", "page load", "10 ms", "success").prop("edgeLon", "cached", "app.3f9c.js · 1 year", "success");
  show(10);
  s.step({
    title: "London fills its own edge",
    narrative: "London's edge misses once (~80 ms to Virginia), keeps a copy, and the next four London users get HITs.",
    insight: "Each edge is filled independently, by the first user near it.",
    code: "fetch",
    active: ["london", "edgeLon", "origin"],
    packet: { edge: "edgeLon-origin", label: "MISS → fetch" },
    traffic: [
      { edge: "edgeLon-origin", label: "200", tone: "success", reverse: true, delay: 0.4 },
      { edge: "london-edgeLon", label: "HIT", tone: "success", reverse: true, delay: 0.7 },
      { edge: "london-edgeLon", label: "HIT", tone: "success", reverse: true, delay: 0.85 },
    ],
  });

  s.step({
    title: "The origin barely notices",
    narrative: "10 page loads, but the origin served only **2** of them. With millions of users the ratio is often **95%+ hits**.",
    insight: "A CDN cuts latency for users and bandwidth for you at the same time.",
    code: "hit",
    active: ["origin", "edgeMum", "edgeLon"],
  });

  if (deploy) {
    s.mem("file", "/app.8a1d.js · new build", "new");
    s.mem("index.html", '<script src="/app.8a1d.js">', "new");
    s.prop("edgeMum", "cached", "app.3f9c.js (unused)", "neutral");
    s.step({
      title: "New deploy: a new file name",
      narrative: "The build puts a hash of the content in the name: new code ships as **app.8a1d.js**, and the HTML now points to it. The old cached copy is simply never asked for again.",
      insight: "Versioned names mean you can cache for a year and still never serve stale code.",
      code: "version",
      active: ["origin", "edgeMum"],
    });
    total++;
    originHits++;
    s.prop("edgeMum", "cached", "app.3f9c.js · app.8a1d.js", "success");
    show(260);
    s.step({
      title: "Each edge fetches the new file once",
      narrative: "The new name is a MISS everywhere, once. Can't rename a file (like `/logo.png`)? Ask the CDN to **purge** it from every edge instead.",
      insight: "Renaming is instant and safe; a purge takes seconds to reach every edge worldwide.",
      code: "version",
      active: ["mumbai", "edgeMum", "origin"],
      packet: { edge: "edgeMum-origin", label: "GET /app.8a1d.js" },
      traffic: [{ edge: "edgeMum-origin", label: "200", tone: "success", reverse: true, delay: 0.5 }],
    });
  }

  if (personal) {
    total += 2;
    originHits += 2;
    s.mem("/account", "Cache-Control: private, no-store", "error");
    show(260);
    s.step({
      title: "A personal page always goes to the origin",
      narrative: "`/account` shows *Asha's* orders, so the origin sends `Cache-Control: private, no-store`. The edge passes it through and **keeps nothing**.",
      insight: "Cache a personal page at the edge and the next user could see someone else's account.",
      code: "private",
      active: ["mumbai", "edgeMum", "origin"],
      packet: { edge: "mumbai-edgeMum", label: "GET /account" },
      traffic: [
        { edge: "edgeMum-origin", label: "GET /account", delay: 0.3 },
        { edge: "edgeMum-origin", label: "private", tone: "warning", reverse: true, delay: 0.6 },
        { edge: "mumbai-edgeMum", label: "X-Cache: MISS", tone: "warning", reverse: true, delay: 0.9 },
      ],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  users(s);
  origin(s, "the only server · Virginia");
  s.edge("mumbai-origin", "mumbai", "origin", { label: "~250 ms", variant: "chaos" });
  s.edge("london-origin", "london", "origin", { label: "~80 ms", variant: "chaos" });

  s.metric("origin bandwidth", "10%", { tone: "success", bar: 0.1 });
  s.step({
    title: "One server for the whole world",
    narrative: "Every user, everywhere, downloads every file straight from the server in **Virginia**.",
    insight: "Simple, and fine while all your users live nearby.",
    code: "origin",
    active: ["mumbai", "london", "origin"],
  });

  s.prop("mumbai", "page load", "~2.5 s", "danger").prop("london", "page load", "~0.9 s", "warning");
  s.step({
    title: "Far-away users wait",
    narrative: "A page needs ~10 round trips (HTML, JS, CSS, images). At **250 ms** each, Mumbai waits seconds before anything shows.",
    insight: "Distance multiplies: every file pays the round trip again.",
    code: "far",
    active: ["mumbai", "origin"],
    packet: { edge: "mumbai-origin", label: "GET /app.js", tone: "warning" },
    traffic: [{ edge: "mumbai-origin", label: "200 (250 ms later)", tone: "warning", reverse: true, delay: 0.7 }],
  });

  s.patchInfra("origin", { status: "busy", load: 0.97 });
  s.metric("origin bandwidth", "98%", { tone: "danger", bar: 0.98 });
  s.step({
    title: "A sale starts: traffic spike",
    narrative: "A sale is announced and **100× more** people open the site. Every one of them downloads the same 400 KB file from the same machine.",
    insight: "Without copies elsewhere, every byte for every user goes through one network pipe.",
    code: "spike",
    active: ["mumbai", "london", "origin"],
    packet: { edge: "mumbai-origin", label: "GET /app.js", tone: "danger" },
    traffic: [
      { edge: "london-origin", label: "GET /app.js", tone: "danger", delay: 0.15 },
      { edge: "mumbai-origin", label: "GET /app.js", tone: "danger", delay: 0.3 },
      { edge: "london-origin", label: "GET /app.js", tone: "danger", delay: 0.45 },
      { edge: "mumbai-origin", label: "GET /app.js", tone: "danger", delay: 0.6 },
    ],
  });

  s.patchInfra("origin", { status: "down", load: 0 });
  s.metric("errors", "100%", { tone: "danger", bar: 1 });
  s.step({
    title: "The origin melts",
    narrative: "The server's bandwidth is used up. Pages time out for **everyone**, right when the most people are trying to buy.",
    insight: "Serving static files from one place turns your busiest moment into an outage.",
    code: "melt",
    active: ["origin"],
    packet: { edge: "london-origin", label: "timeout", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const cdn: PatternDefinition = {
  id: "cdn",
  name: "CDN",
  category: "caching",
  tagline: "Copies of your files on servers near every user",
  intent: "Serve static files from edge servers close to users, so pages load fast and the origin server only sends each file once per region.",
  controls: [
    { type: "toggle", key: "deploy", label: "New deploy", icon: "reset" },
    { type: "toggle", key: "personal", label: "Personal page", icon: "lock" },
  ],
  defaultConfig: { deploy: false, personal: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 25], [10, 70], [48, 25], [48, 70], [88, 48]],
    edges: [[0, 2], [1, 3], [2, 4], [3, 4]],
  },
  snippets: () => import("./snippets/cdn"),
  anti: {
    title: "Everyone downloads from the origin",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Users are spread across countries and your server is in one place.",
      "**Static files**: JS, CSS, images, fonts, videos, downloads. They are the same for everyone.",
      "Traffic spikes (sales, launches, viral posts) that would swamp your origin's bandwidth.",
    ],
    avoidWhen: [
      "Personal or per-user responses (account pages, carts): mark them `private, no-store` so edges never keep them.",
      "Content that changes every second and must always be fresh, unless you use very short max-age values.",
      "A small internal tool used from one office: the extra setup buys nothing.",
    ],
    related: [
      { id: "cacheAside", note: "Same idea one layer down: a cache near the database instead of near the user." },
      { id: "loadBalancer", note: "The origin behind a CDN is usually still a load-balanced pool." },
      { id: "rateLimiter", note: "CDNs also absorb floods and often rate-limit at the edge." },
    ],
  },
  interview: {
    pitch:
      "A CDN is a network of **edge servers** in many cities that keep copies of my static files. A user's request goes to the nearest edge; on a **hit** it answers in ~10 ms, on a **miss** it fetches once from the origin and keeps the copy as long as `Cache-Control: max-age` allows. That cuts latency for users and bandwidth for the origin. For deploys I use **content-hashed file names**, so I can cache for a year and never serve stale code.",
    followUps: [
      {
        level: "beginner",
        q: "What should never be cached at the edge?",
        a: "Anything personal: account pages, carts, API responses with user data. Send `Cache-Control: private, no-store`, and be careful with cookies and `Vary` headers.",
      },
      {
        level: "beginner",
        q: "Why is a nearby copy so much faster?",
        a: "Data can't travel faster than light, and a page needs several round trips. From India to a server in the US, each trip takes a quarter of a second or so. An edge server in the same city answers in about 10 ms.",
      },
      {
        level: "experienced",
        q: "How do you update a file that's cached everywhere?",
        a: "Best: **versioned names** (`app.3f9c.js` → `app.8a1d.js`), so the HTML points to a new URL. Otherwise **purge / invalidate** the path through the CDN's API, which takes seconds to reach every edge. Keep HTML itself on a short max-age.",
      },
      {
        level: "experienced",
        q: "Push or pull CDN?",
        a: "**Pull** (most common): edges fetch from the origin on the first miss. **Push**: you upload files to the CDN ahead of time, useful for big files like videos or game patches.",
      },
      {
        level: "experienced",
        q: "How does the user reach the nearest edge?",
        a: "Through **DNS** (the CDN's DNS answers with a nearby edge's IP) or **anycast** (many edges share one IP and the network routes to the closest).",
      },
      {
        level: "senior",
        q: "You purge everything, and the origin falls over. What happened, and how do you prevent it?",
        a: "Every edge missed at once and asked the origin for the same files. Add an **origin shield**: one middle cache that all edges ask first. Join identical requests, so that only one goes to the origin. Let edges serve the old copy while they fetch a new one (`stale-while-revalidate`). And purge single paths, not the whole site.",
      },
    ],
    tradeoffs: [
      "Long max-age = fast and cheap, but stale unless file names are versioned; short max-age = fresher but more origin traffic.",
      "First visitor per edge still pays the full trip (cold cache); popular files warm up quickly, rare ones may never hit.",
      "Cost per GB and vendor features (purge speed, edge logic) vary; the CDN becomes part of your critical path.",
    ],
    numbers: [
      "Edge hit: ~5–20 ms; trip to another continent: 150–300 ms",
      "Good CDN hit ratio for static assets: 90–99%",
      "Purge propagation: a few seconds to a few minutes",
    ],
  },
  refactor: [
    {
      title: "Put an edge near Mumbai",
      narrative: "Mumbai users now talk to a nearby CDN edge, which fetches from the origin only when it doesn't have the file.",
      insight: "Users get a short trip; the long trip happens once per file, not once per user.",
      code: "fetch",
      cut: ["mumbai-origin"],
      add: ["edgeMum", "cdn"],
      wire: ["mumbai-edgeMum", "edgeMum-origin"],
    },
    {
      title: "Keep copies as long as Cache-Control says",
      narrative: "The origin sends `Cache-Control: max-age`, and the edge keeps its copy for that long.",
      insight: "The origin stays in charge of freshness; the edge just obeys.",
      code: "store",
    },
    {
      title: "Add an edge near London",
      narrative: "London gets its own edge, filled by its own first visitor.",
      insight: "Each region warms up its own copy, independently.",
      code: "hit",
      cut: ["london-origin"],
      add: ["edgeLon"],
      wire: ["london-edgeLon", "edgeLon-origin"],
    },
    {
      title: "Version file names on every deploy",
      narrative: "The build adds a content hash to each file name, so new code always has a new URL.",
      insight: "You get year-long caching and instant deploys at the same time.",
      code: "version",
    },
  ],
};
