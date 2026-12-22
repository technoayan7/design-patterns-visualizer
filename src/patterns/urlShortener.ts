import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const CODE = "8sud3";
const LONG = "bigshop.com/sale?id=981…";

function build(config: PatternConfig): SimStep[] {
  const permanent = readBool(config, "permanent");
  const viral = readBool(config, "viral");
  const idsDown = readBool(config, "idsDown");
  const s = new Scene();

  s.infra("users", 0, 0, { caption: "clients", title: "Browsers", icon: "globe" });
  s.infra("api", 0, 0, {
    caption: "app servers",
    title: "Link service",
    icon: "server",
    status: "up",
    props: [{ key: "ids in hand", value: "none" }],
    load: 0.1,
  });
  s.infra("ids", 0, 0, {
    caption: "id generator",
    title: "Counter",
    icon: "key",
    status: "up",
    props: [{ key: "given up to", value: "125,000,000" }],
  });
  s.infra("db", 0, 0, {
    caption: "database · source of truth",
    title: "Links",
    icon: "database",
    status: "up",
    props: [
      { key: CODE, value: "—" },
      { key: "reads", value: "0" },
    ],
    load: 0.05,
  });
  s.infra("redis", 0, 0, {
    caption: "redis · cache",
    title: "Hot links",
    icon: "zap",
    status: "up",
    props: [{ key: CODE, value: "—" }],
    load: 0.05,
  });
  s.infra("queue", 0, 0, {
    caption: "kafka · topic",
    title: "clicks",
    icon: "partition",
    status: "up",
    props: [{ key: "waiting", value: "0" }],
  });
  s.infra("stats", 0, 0, {
    caption: "stats worker",
    title: "Click counter",
    icon: "chart",
    status: "up",
    props: [{ key: `clicks ${CODE}`, value: "0" }],
  });
  s.edge("users-api", "users", "api", { label: "HTTPS" });
  s.edge("api-ids", "api", "ids", { label: "block of ids" });
  s.edge("api-db", "api", "db", { label: "code → long URL" });
  s.edge("api-redis", "api", "redis", { label: "lookup" });
  s.edge("api-queue", "api", "queue", { label: "click event" });
  s.edge("queue-stats", "queue", "stats", { label: "batches" });

  s.metric("new links", "40 / s", { tone: "success", bar: 0.05 })
    .metric("redirects", "4,000 / s", { tone: "warning", bar: 0.5 })
    .metric("redirect time", "—");
  s.mem("storage, 5 years", "6 billion links ≈ 3 TB", "value").mem(CODE, "not created yet", "null");
  s.step({
    title: "Start with the numbers",
    narrative: "Say people create **100 million links a month** and open each one about 100 times. That's about **40 writes** and **4,000 reads** every second.",
    insight: "Reads beat writes 100 to 1, so the design should make *opening* a link as cheap as possible.",
    code: "size",
    active: ["users", "api"],
  });

  s.step({
    title: "Someone shortens a link",
    narrative: "A user pastes a long URL and presses **Shorten**. The browser sends `POST /links`.",
    insight: "The whole job is to store one pair: a short code and the long URL behind it.",
    code: "create",
    active: ["users", "api"],
    packet: { edge: "users-api", label: "POST /links" },
  });

  s.prop("ids", "given up to", "125,001,000", "accent").prop("api", "ids in hand", "1,000", "success");
  s.mem("ids in hand", "125,000,001 … 125,001,000", "new");
  s.step({
    title: "Take a block of ids",
    narrative: "Every link needs its own number. The server asks the counter for a **block of 1,000 ids** and then hands them out from its own memory.",
    insight: "No two servers ever hold the same block, so codes can't clash and nobody needs to check the database first.",
    code: "block",
    active: ["api", "ids"],
    packet: { edge: "api-ids", label: "give me 1,000" },
    traffic: [{ edge: "api-ids", label: "125,000,001 +", tone: "success", reverse: true, delay: 0.6 }],
  });

  s.prop("api", "ids in hand", "999", "success");
  s.mem("base62(125,000,001)", CODE, "new");
  s.step({
    title: "Turn the number into a short code",
    narrative: `The server writes id 125,000,001 using 62 characters (\`0-9\`, \`a-z\`, \`A-Z\`) instead of 10 digits. It becomes **${CODE}**.`,
    insight: "Six base62 characters cover about 56 billion links, far more than the 6 billion we expect in five years.",
    code: "encode",
    active: ["api"],
  });

  s.prop("db", CODE, "bigshop.com/…", "accent");
  s.mem(CODE, LONG, "new");
  s.step({
    title: "Save it and reply",
    narrative: `The pair \`${CODE}\` → long URL goes into the database, and the user gets \`sho.rt/${CODE}\` back.`,
    insight: "It's one tiny row found by one key, so a simple key-value store works well and is easy to shard by code.",
    code: "save",
    active: ["users", "api", "db"],
    packet: { edge: "api-db", label: `INSERT ${CODE}`, tone: "success" },
    traffic: [{ edge: "users-api", label: `sho.rt/${CODE}`, tone: "success", reverse: true, delay: 0.6 }],
  });

  if (idsDown) {
    s.patchInfra("ids", { status: "down" });
    s.step({
      title: "The counter goes down",
      narrative: "The counter crashes. The server still has **999 ids** in memory, so it keeps creating links as if nothing happened.",
      insight: "Blocks buy time. If a server crashes, its leftover ids are simply never used, and that's fine: there are billions.",
      code: "block",
      active: ["users", "api"],
      packet: { edge: "users-api", label: "POST /links" },
      traffic: [{ edge: "users-api", label: "sho.rt/8sud4", tone: "success", reverse: true, delay: 0.6 }],
    });
    s.prop("api", "ids in hand", "998", "success");
    s.patchInfra("ids", { status: "up" });
  }

  s.prop("db", "reads", "1", "accent").prop("redis", CODE, "bigshop.com/…", "success");
  s.metric("redirect time", "20 ms", { tone: "warning", bar: 0.4 });
  s.step({
    title: "The first person opens it",
    narrative: `Someone clicks \`sho.rt/${CODE}\`. Redis doesn't know the code yet, so the server reads the database once and keeps a copy in Redis.`,
    insight: "This is cache-aside. Links almost never change, so the copy is safe to keep for a long time.",
    code: "miss",
    active: ["api", "redis", "db"],
    packet: { edge: "api-redis", label: "miss", tone: "warning", reverse: true },
    traffic: [
      { edge: "api-db", label: `SELECT ${CODE}`, delay: 0.35 },
      { edge: "api-redis", label: `SET ${CODE}`, tone: "success", delay: 0.8 },
    ],
  });

  s.step({
    title: permanent ? "Answer with a 301" : "Answer with a 302",
    narrative: permanent
      ? "The server replies **301 Moved Permanently**. The browser remembers it, so next time it goes straight to the shop **without asking us**."
      : "The server replies **302 Found** with the long URL, and the browser jumps to the shop. Next time, it will ask us again.",
    insight: permanent
      ? "301 takes load off the servers, but repeat clicks become invisible and a wrong link is hard to fix."
      : "302 means every click passes through us, so we can count it and still change or switch off the link.",
    code: "redirect",
    active: ["users", "api"],
    packet: { edge: "users-api", label: `${permanent ? 301 : 302} → bigshop.com`, tone: "success", reverse: true },
  });

  s.prop("queue", "waiting", "1", "accent");
  s.step({
    title: "Note the click, don't count it yet",
    narrative: "The server drops a small *someone clicked* event into Kafka. The visitor never waits for the counting.",
    insight: "Redirecting must be instant, but counting can be a few seconds late. A queue keeps the two apart.",
    code: "click",
    active: ["api", "queue"],
    packet: { edge: "api-queue", label: `click ${CODE}` },
  });

  if (viral) {
    s.patchInfra("api", { load: 0.6 }).patchInfra("redis", { load: 0.55 });
    s.prop("queue", "waiting", "50,000", "warning");
    s.metric("redirects", "50,000 / s", { tone: "danger", bar: 1 }).metric("redirect time", "2 ms", { tone: "success", bar: 0.05 });
    s.step({
      title: "The link goes viral",
      narrative: "A celebrity shares it, and **50,000 people a second** click. Redis answers them all, and the database still shows **one** read.",
      insight: "One hot key can overload a single Redis node, so each app server can also keep the hottest links in its own memory.",
      code: "hit",
      active: ["users", "api", "redis"],
      packet: { edge: "users-api", label: "click" },
      traffic: [
        { edge: "users-api", label: "click", delay: 0.15 },
        { edge: "users-api", label: "click", delay: 0.3 },
        { edge: "api-redis", label: "HIT", tone: "success", reverse: true, delay: 0.4 },
        { edge: "api-redis", label: "HIT", tone: "success", reverse: true, delay: 0.55 },
        { edge: "api-queue", label: "clicks", delay: 0.7 },
      ],
    });
  } else {
    s.patchInfra("redis", { load: 0.2 });
    s.prop("queue", "waiting", permanent ? "3" : "4", "accent");
    s.metric("redirect time", "2 ms", { tone: "success", bar: 0.05 });
    s.step({
      title: "Everyone after that is fast",
      narrative: permanent
        ? "Two **new** visitors click and get their answer from Redis in about **2 ms**. The first visitor clicks again too, but their browser skips us."
        : "Three more people click. Redis has the link, so each redirect takes about **2 ms** and the database isn't touched.",
      insight: "A small share of links gets most of the clicks, so a modest cache handles most of the traffic.",
      code: "hit",
      active: ["users", "api", "redis"],
      packet: { edge: "users-api", label: `GET /${CODE}` },
      traffic: [
        { edge: "api-redis", label: "HIT", tone: "success", reverse: true, delay: 0.4 },
        { edge: "users-api", label: String(permanent ? 301 : 302), tone: "success", reverse: true, delay: 0.75 },
      ],
    });
  }

  const clicks = viral ? "50,000" : permanent ? "3" : "4";
  s.prop("queue", "waiting", "0").prop("stats", `clicks ${CODE}`, permanent ? `${clicks} (+ unseen)` : clicks, permanent ? "warning" : "success");
  s.mem("click count", permanent ? `${clicks}, repeat clicks missing` : clicks, permanent ? "error" : "new");
  s.step({
    title: "Count clicks in batches",
    narrative: permanent
      ? `The worker adds up the events and saves **${clicks}** clicks. Repeat clicks from the same browser are missing: the 301 hid them.`
      : `A worker reads the events in batches and adds **${clicks}** to the link's total in a single write.`,
    insight: "One write per batch instead of one per click keeps even a viral link cheap to count.",
    code: "count",
    active: ["queue", "stats"],
    packet: { edge: "queue-stats", label: `+${clicks}`, tone: "success" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("users", 0, 0, { caption: "clients", title: "Browsers", icon: "globe" });
  s.infra("api", 0, 0, { caption: "one server", title: "Link service", icon: "server", status: "up", props: [{ key: "code", value: "—" }], load: 0.1 });
  s.infra("db", 0, 0, {
    caption: "database",
    title: "Links",
    icon: "database",
    status: "up",
    props: [
      { key: "queries", value: "0" },
      { key: "waiting", value: "0" },
    ],
    load: 0.1,
  });
  s.edge("users-api", "users", "api", { label: "HTTPS" });
  s.edge("api-db", "api", "db", { label: "everything", variant: "chaos" });
  s.metric("redirect time", "—").metric("db load", "low", { tone: "success", bar: 0.1 });

  s.prop("api", "code", "x7Kp2 ?", "warning");
  s.step({
    title: "Make up a random code",
    narrative: "To shorten a link, the server invents a random code like `x7Kp2` and hopes nobody has it yet.",
    insight: "Hope isn't a guarantee, so it has to check.",
    code: "random",
    active: ["users", "api"],
    packet: { edge: "users-api", label: "POST /links" },
  });

  s.prop("db", "queries", "3", "warning").prop("api", "code", "m3Qa9", "accent");
  s.step({
    title: "Check, clash, try again",
    narrative: "It asks the database whether the code is taken. It is, so it makes a new one and asks again.",
    insight: "The fuller the table gets, the more clashes and retries. Two servers can also both see *free* and pick the same code.",
    code: "check",
    active: ["api", "db"],
    packet: { edge: "api-db", label: "x7Kp2 free?" },
    traffic: [
      { edge: "api-db", label: "taken", tone: "danger", reverse: true, delay: 0.35 },
      { edge: "api-db", label: "m3Qa9 free?", delay: 0.7 },
    ],
  });

  s.prop("db", "queries", "5", "warning").patchInfra("db", { load: 0.4 });
  s.metric("redirect time", "40 ms", { tone: "warning", bar: 0.3 }).metric("db load", "medium", { tone: "warning", bar: 0.4 });
  s.step({
    title: "Every click reads and writes",
    narrative: "Opening a link reads the row, then runs `UPDATE … clicks = clicks + 1` **before** redirecting.",
    insight: "The visitor waits for a number they'll never see.",
    code: "update",
    active: ["users", "api", "db"],
    packet: { edge: "api-db", label: "SELECT m3Qa9" },
    traffic: [{ edge: "api-db", label: "UPDATE clicks+1", tone: "warning", delay: 0.5 }],
  });

  s.prop("db", "waiting", "3,000", "danger").patchInfra("db", { status: "busy", load: 0.95 });
  s.metric("redirect time", "4 s", { tone: "danger", bar: 0.9 }).metric("db load", "very high", { tone: "danger", bar: 0.95 });
  s.step({
    title: "A popular link locks its own row",
    narrative: "Thousands of people click the same link. Each update must **lock the same row**, so they all wait in one line.",
    insight: "More app servers won't help: they'd all be waiting for the same row.",
    code: "lock",
    active: ["api", "db"],
    packet: { edge: "api-db", label: "UPDATE", tone: "warning" },
    traffic: [1, 2, 3, 4].map((n) => ({ edge: "api-db", label: "UPDATE", tone: "warning" as const, delay: n * 0.15 })),
  });

  s.patchInfra("db", { status: "down", load: 1 });
  s.metric("redirect time", "errors", { tone: "danger", bar: 1 }).metric("db load", "overloaded", { tone: "danger", bar: 1 });
  s.mem("database", "too many connections", "error");
  s.step({
    title: "One popular link breaks every link",
    narrative: "The database runs out of connections. Now **no** short link works, not just the popular one.",
    insight: "Creating, redirecting and counting all share one database, so they all fail together.",
    code: "overload",
    active: ["users", "api", "db"],
    packet: { edge: "users-api", label: "500 error", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const urlShortener: PatternDefinition = {
  id: "urlShortener",
  name: "Design a URL Shortener",
  category: "caseStudies",
  tagline: "TinyURL: short codes, fast redirects, click counts",
  intent: "Turn long links into short ones and redirect millions of clicks without making anyone wait.",
  controls: [
    { type: "toggle", key: "viral", label: "A link goes viral", icon: "trending" },
    { type: "toggle", key: "permanent", label: "Use 301 instead of 302", icon: "split" },
    { type: "toggle", key: "idsDown", label: "Id counter goes down", icon: "power" },
  ],
  defaultConfig: { viral: false, permanent: false, idsDown: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 45], [34, 45], [62, 10], [62, 34], [62, 58], [62, 84], [90, 84]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [1, 5], [5, 6]],
  },
  snippets: () => import("./snippets/urlShortener"),
  anti: {
    title: "One server, random codes",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "The interviewer asks for **TinyURL, Bitly or Pastebin**: they all share this shape.",
      "The system is **read-heavy** and each read is one lookup by key.",
      "You need short unique codes made by many servers at once (coupons, invite links, order numbers).",
    ],
    avoidWhen: [
      "You have a few thousand links: one database table with an auto-increment id is enough.",
      "Links must be **impossible to guess** (private documents): sequential codes can be walked through, so use long random tokens.",
      "Every click must be counted exactly and right away: queued counts lag by a few seconds.",
    ],
    related: [
      { id: "cacheAside", note: "The redirect path is cache-aside: Redis first, then the database." },
      { id: "sharding", note: "When the links no longer fit on one machine, shard them by short code." },
      { id: "pubSub", note: "Click events go through a queue so that counting never slows a redirect." },
      { id: "rateLimiter", note: "Limit `POST /links` per user, or spammers will fill the table." },
    ],
  },
  interview: {
    pitch:
      "It's a **read-heavy key-value lookup**: about 40 new links and 4,000 redirects a second. To create a link, a server takes the next id from a block it reserved, writes it in **base62** and stores code → URL. To open one, it checks **Redis**, falls back to the database, and answers with a **302**. Clicks go onto a queue and are counted in batches, so analytics never slow a redirect.",
    followUps: [
      {
        level: "beginner",
        q: "How can a 6-character code stand for a long URL?",
        a: "The code isn't a squeezed version of the URL. It's a **key**. The database has a row that says *this code belongs to this URL*. Opening the short link looks up that row and sends you on.",
      },
      {
        level: "beginner",
        q: "What is base62?",
        a: "A way to write numbers using 62 characters: `a–z`, `A–Z` and `0–9`. Because there are more characters than in normal numbers, codes stay short. Six of them are enough for about 56 billion links.",
      },
      {
        level: "experienced",
        q: "Why not hash the long URL and keep the first few characters?",
        a: "Short hashes clash, so every insert needs a check and a retry. It also gives two users the same code for the same URL, although they may want separate stats. A counter never clashes.",
      },
      {
        level: "experienced",
        q: "301 or 302?",
        a: "**302** if you want click counts or need to change links later, because every click comes back to you. **301** lets browsers cache the redirect: less load, but you lose sight of repeat clicks.",
      },
      {
        level: "experienced",
        q: "Sequential codes are easy to guess. Is that a problem?",
        a: "For public links, usually not. If it is, scramble the id with a reversible function before base62, so codes look random but still never clash.",
      },
      {
        level: "senior",
        q: "Isn't the counter a single point of failure?",
        a: "Servers take ids in **blocks**, so they keep working for a while if it dies. Run it on a replicated store, or give two counters separate ranges (one odd, one even).",
      },
    ],
    tradeoffs: [
      "Counter + base62 never clashes, but codes can be guessed; random codes are the other way round.",
      "302 gives full analytics, 301 gives less traffic.",
      "Counting through a queue keeps redirects fast, but totals are a few seconds behind.",
    ],
    numbers: [
      "62⁶ ≈ 56 billion codes, 62⁷ ≈ 3.5 trillion",
      "100 million links a month ≈ 40 writes/s; at 100 reads each ≈ 4,000 reads/s",
      "6 billion links × 500 bytes ≈ 3 TB in five years",
    ],
  },
  refactor: [
    {
      title: "Hand out ids instead of guessing codes",
      narrative: "Add a counter that gives each server its own block of ids. Base62 turns an id into a short code.",
      insight: "Fixes clashes: every code is unique from the start, with no check and no retry.",
      code: "block",
      add: ["api", "ids"],
      wire: ["api-ids"],
    },
    {
      title: "Put a cache in front of redirects",
      narrative: "Keep popular links in Redis. The database is only read when Redis doesn't know a code.",
      insight: "Fixes slow reads: about 100 clicks per link now cost the database about one read.",
      code: "hit",
      add: ["redis"],
      wire: ["api-redis"],
    },
    {
      title: "Send clicks to a queue",
      narrative: "Stop updating the link's row on every click. Drop an event into Kafka and redirect right away.",
      insight: "Fixes the locked row: a popular link no longer makes everyone wait in one line.",
      code: "click",
      add: ["queue", "db"],
      wire: ["api-queue", "api-db"],
    },
    {
      title: "Count in batches",
      narrative: "A worker reads the queue and saves totals every few seconds, in its own table.",
      insight: "Thousands of clicks become one write, and a slow report can't slow down a redirect.",
      code: "count",
      add: ["stats"],
      wire: ["queue-stats"],
    },
  ],
};
