import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function build(config: PatternConfig): SimStep[] {
  const expire = readBool(config, "expire");
  const update = readBool(config, "update");
  const redisDown = readBool(config, "redisDown");
  const s = new Scene();
  let hits = 0;
  let requests = 0;
  let dbReads = 0;

  const hitRate = () => {
    const rate = requests ? hits / requests : 0;
    s.metric("hit rate", requests ? `${Math.round(rate * 100)}%` : "—", { tone: rate >= 0.7 ? "success" : rate > 0 ? "warning" : "neutral", bar: rate });
    s.prop("app", "requests", requests);
  };
  const read = (load: number) => {
    dbReads++;
    s.prop("db", "reads", dbReads, "accent");
    s.patchInfra("db", { load });
    s.metric("db load", `${dbReads} ${dbReads === 1 ? "query" : "queries"}`, { tone: load > 0.5 ? "warning" : "success", bar: load });
  };

  s.infra("users", 0, 0, { caption: "clients", title: "Users", icon: "users" });
  s.infra("app", 0, 0, { caption: "app server", title: "App", icon: "server", status: "up", props: [{ key: "requests", value: "0" }], load: 0.1 });
  s.infra("redis", 0, 0, {
    caption: "redis · cache",
    title: "Redis",
    icon: "zap",
    status: "up",
    props: [
      { key: "keys", value: "0" },
      { key: "user:42", value: "—" },
    ],
    load: 0.05,
  });
  s.infra("db", 0, 0, {
    caption: "database · source of truth",
    title: "Database",
    icon: "database",
    status: "up",
    props: [
      { key: "query", value: "~50 ms" },
      { key: "reads", value: "0" },
    ],
    load: 0.1,
  });
  s.edge("users-app", "users", "app", { label: "GET /users/42" });
  s.edge("app-redis", "app", "redis", { label: "user:42" });
  s.edge("app-db", "app", "db", { label: "SQL" });

  s.mem("cache", "{}", "ref").mem("user:42", "not cached", "null");
  s.metric("hit rate", "—").metric("latency", "—").metric("db load", "0 queries", { tone: "success", bar: 0.1 });
  s.step({
    title: "App, cache and database",
    narrative: "A profile page needs data from the **database**. Next to the app sits **Redis**: a small, very fast store that keeps data in memory.",
    insight: "The database is the source of truth. Redis only keeps copies of what people read most.",
    code: "cache",
    active: ["app", "redis", "db"],
  });

  requests++;
  hitRate();
  s.step({
    title: "Ask Redis first",
    narrative: "Someone opens profile 42. Before touching the database, the app asks Redis: `GET user:42`.",
    insight: "Asking the cache costs about a millisecond, so it's worth trying first every time.",
    code: "lookup",
    active: ["users", "app", "redis"],
    packet: { edge: "users-app", label: "GET /users/42" },
    traffic: [{ edge: "app-redis", label: "GET user:42", delay: 0.5 }],
  });

  hitRate();
  s.step({
    title: "Cache miss",
    narrative: "Redis has never seen this key, so it answers `(nil)`. This is a **cache miss**.",
    insight: "The first read of any key is always a miss: the cache only knows what someone already asked for.",
    code: "miss",
    active: ["app", "redis"],
    packet: { edge: "app-redis", label: "(nil)", tone: "warning", reverse: true },
  });

  read(0.35);
  s.metric("latency", "50 ms", { tone: "warning", bar: 0.5 });
  s.step({
    title: "Read the database (slow)",
    narrative: "The app runs the real query. The database reads from disk and answers in about **50 ms**.",
    insight: "50 ms is fine once, but running the same query for every visitor adds up fast.",
    code: "db",
    active: ["app", "db"],
    packet: { edge: "app-db", label: "SELECT … id=42" },
    traffic: [{ edge: "app-db", label: "{name: Asha}", tone: "success", reverse: true, delay: 0.6 }],
  });

  s.prop("redis", "keys", "1", "accent").prop("redis", "user:42", "TTL 60 s", "success");
  s.mem("cache", "{ user:42 }", "ref").mem("user:42", '{"name":"Asha"} · 60 s', "new");
  s.step({
    title: "Keep a copy for 60 seconds",
    narrative: "Before answering, the app saves the row in Redis with a **TTL** (time to live): `SET user:42 … EX 60`.",
    insight: "The TTL is a safety net: even if nobody clears the key, old data disappears on its own after a minute.",
    code: "fill",
    active: ["app", "redis"],
    packet: { edge: "app-redis", label: "SET user:42 EX 60", tone: "success" },
  });

  s.metric("latency", "51 ms", { tone: "warning", bar: 0.51 });
  s.step({
    title: "Answer the user",
    narrative: "The page loads. This first visit took about **51 ms**: one quick cache check plus one database query.",
    insight: "Cache-aside barely slows down a miss: it only adds one fast Redis round-trip.",
    code: "return",
    active: ["users", "app"],
    packet: { edge: "users-app", label: "200 OK · 51 ms", tone: "success", reverse: true },
  });

  requests++;
  hits++;
  hitRate();
  s.patchInfra("db", { load: 0.1 });
  s.metric("latency", "1 ms", { tone: "success", bar: 0.02 });
  s.step({
    title: "Same page again: cache hit",
    narrative: "A second visitor opens the same profile. Redis has it: a **HIT** in about **1 ms**. The database isn't touched.",
    insight: "Memory is roughly 50× faster than a database query, and the database stays free for other work.",
    code: "hit",
    active: ["users", "app", "redis"],
    packet: { edge: "users-app", label: "GET /users/42" },
    traffic: [
      { edge: "app-redis", label: "GET user:42", delay: 0.4 },
      { edge: "app-redis", label: "HIT {name: Asha}", tone: "success", reverse: true, delay: 0.8 },
    ],
  });

  requests += 4;
  hits += 4;
  hitRate();
  s.patchInfra("redis", { load: 0.25 });
  s.patchInfra("db", { load: 0.05 });
  s.metric("db load", "1 query", { tone: "success", bar: 0.05 });
  s.step({
    title: "A burst of repeat requests",
    narrative: "Four more people open profile 42. All four are hits, and the database has still done just **one** read.",
    insight: "For popular data, hit rates above 90% are normal: the database only sees a small slice of the traffic.",
    code: "burst",
    active: ["users", "app", "redis"],
    packet: { edge: "users-app", label: "req-3" },
    traffic: [
      { edge: "users-app", label: "req-4", delay: 0.15 },
      { edge: "users-app", label: "req-5", delay: 0.3 },
      { edge: "users-app", label: "req-6", delay: 0.45 },
      { edge: "app-redis", label: "HIT", tone: "success", reverse: true, delay: 0.5 },
      { edge: "app-redis", label: "HIT", tone: "success", reverse: true, delay: 0.65 },
      { edge: "app-redis", label: "HIT", tone: "success", reverse: true, delay: 0.8 },
      { edge: "app-redis", label: "HIT", tone: "success", reverse: true, delay: 0.95 },
    ],
  });

  const refill = (label: string) => [
    { edge: "app-redis", label: "(nil)", tone: "warning" as const, reverse: true, delay: 0.3 },
    { edge: "app-db", label, delay: 0.55 },
    { edge: "app-redis", label: "SET user:42 EX 60", tone: "success" as const, delay: 0.85 },
  ];

  if (expire) {
    s.prop("redis", "keys", "0").prop("redis", "user:42", "expired", "warning");
    s.mem("cache", "{}", "ref").mem("user:42", "expired", "null");
    s.step({
      title: "60 seconds later, the key expires",
      narrative: "A minute passes. Redis deletes `user:42` by itself because its TTL ran out.",
      insight: "A TTL caps how old cached data can ever be: here, 60 seconds at most.",
      code: "ttl",
      active: ["redis"],
    });

    requests++;
    hitRate();
    read(0.3);
    s.prop("redis", "keys", "1", "accent").prop("redis", "user:42", "TTL 60 s", "success");
    s.mem("cache", "{ user:42 }", "ref").mem("user:42", '{"name":"Asha"} · 60 s', "new");
    s.metric("latency", "51 ms", { tone: "warning", bar: 0.51 });
    s.step({
      title: "One miss refills it",
      narrative: "The next visitor misses. The app reads the database once and stores a fresh copy for another 60 s.",
      insight: "Only one request pays the slow path; everyone after it hits again.",
      code: "expire",
      active: ["app", "redis", "db"],
      packet: { edge: "app-redis", label: "GET user:42" },
      traffic: refill("SELECT … id=42"),
    });
  }

  if (update) {
    s.prop("db", "name", "Asha K", "accent");
    s.mem("database", '{"name":"Asha K"}', "new").mem("user:42", '{"name":"Asha"} · stale!', "error");
    s.step({
      title: "Profile is updated",
      narrative: "Asha changes her name to **Asha K**. The app writes it to the database first, because that's the source of truth. Redis still holds the old name.",
      insight: "Right now the cache is **stale**: a read would show the old name.",
      code: "write",
      active: ["users", "app", "db"],
      packet: { edge: "users-app", label: "PUT /users/42" },
      traffic: [{ edge: "app-db", label: "UPDATE name='Asha K'", delay: 0.5 }],
    });

    s.prop("redis", "keys", "0").prop("redis", "user:42", "deleted", "danger");
    s.mem("cache", "{}", "ref").mem("user:42", "not cached", "null");
    s.step({
      title: "Delete the cached copy",
      narrative: "Then the app runs `DEL user:42`. It doesn't write the new name into Redis; it just throws the old copy away.",
      insight: "Deleting is safer than updating: if two updates race, writing values can leave the older one in Redis, but a delete always makes the next read fetch the truth.",
      code: "invalidate",
      active: ["app", "redis"],
      packet: { edge: "app-redis", label: "DEL user:42", tone: "danger" },
    });

    requests++;
    hitRate();
    read(0.3);
    s.prop("redis", "keys", "1", "accent").prop("redis", "user:42", "TTL 60 s", "success");
    s.mem("cache", "{ user:42 }", "ref").mem("user:42", '{"name":"Asha K"} · 60 s', "new");
    s.step({
      title: "The next read gets fresh data",
      narrative: "The next visitor misses, the app reads **Asha K** from the database and caches it again.",
      insight: "Update the database, then delete the key: that's the standard write path for cache-aside.",
      code: "fill",
      active: ["app", "redis", "db"],
      packet: { edge: "app-redis", label: "GET user:42" },
      traffic: refill("SELECT … id=42"),
    });
  }

  if (redisDown) {
    s.patchInfra("redis", { status: "down", load: 0 });
    s.prop("redis", "keys", "—").prop("redis", "user:42", "unreachable", "danger");
    s.mem("cache", "unreachable", "error");
    s.step({
      title: "Redis goes down",
      narrative: "The Redis server crashes, and every cached copy goes with it.",
      insight: "That's OK: nothing in Redis was the only copy. The database still has everything.",
      code: "down",
      active: ["redis"],
    });

    requests++;
    hitRate();
    read(0.6);
    s.patchInfra("db", { status: "busy" });
    s.metric("latency", "50 ms", { tone: "warning", bar: 0.5 });
    s.step({
      title: "Fall back to the database",
      narrative: "The app notices Redis isn't answering and goes straight to the database. Pages are slower, about **50 ms**, but they still load.",
      insight: "A cache is a speed-up, not the source of truth. Give Redis calls a short timeout so a dead cache doesn't hang every request.",
      code: "fallback",
      active: ["users", "app", "db"],
      packet: { edge: "users-app", label: "GET /users/42" },
      traffic: [
        { edge: "app-redis", label: "GET ✗ timeout", tone: "danger", delay: 0.25 },
        { edge: "app-db", label: "SELECT … id=42", delay: 0.5 },
        { edge: "users-app", label: "200 OK · 50 ms", tone: "warning", reverse: true, delay: 0.9 },
      ],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("users", 0, 0, { caption: "clients", title: "Users", icon: "users" });
  s.infra("app", 0, 0, { caption: "app server", title: "App", icon: "server", status: "up", props: [{ key: "requests", value: "1" }], load: 0.1 });
  s.infra("db", 0, 0, {
    caption: "database · source of truth",
    title: "Database",
    icon: "database",
    status: "up",
    props: [
      { key: "query", value: "~50 ms" },
      { key: "running", value: "1" },
    ],
    load: 0.15,
  });
  s.edge("users-app", "users", "app", { label: "GET /users/42" });
  s.edge("app-db", "app", "db", { label: "SQL" });

  s.mem("cache", "none", "null");
  s.metric("hit rate", "no cache", { tone: "neutral" })
    .metric("latency", "50 ms", { tone: "success", bar: 0.17 })
    .metric("db load", "1 query", { tone: "success", bar: 0.15 });
  s.step({
    title: "Every read goes to the database",
    narrative: "There is no cache. To show profile 42, the app runs a database query **every single time**.",
    insight: "Fine for a handful of users: the database answers in about 50 ms.",
    code: "db",
    active: ["users", "app", "db"],
    packet: { edge: "users-app", label: "GET /users/42" },
    traffic: [{ edge: "app-db", label: "SELECT … id=42", delay: 0.5 }],
  });

  s.prop("app", "requests", "6", "accent");
  s.step({
    title: "Six people open the same profile",
    narrative: "A post links to Asha's profile and six people click at once. Same page, same data.",
    insight: "Popular data is read far more often than it changes, which is exactly what a cache is for.",
    code: "same",
    active: ["users", "app"],
    packet: { edge: "users-app", label: "req-1" },
    traffic: [2, 3, 4, 5, 6].map((n, i) => ({ edge: "users-app", label: `req-${n}`, delay: (i + 1) * 0.15 })),
  });

  s.prop("db", "running", "6", "warning").patchInfra("db", { status: "busy", load: 0.8 });
  s.metric("db load", "6 queries", { tone: "warning", bar: 0.8 });
  s.step({
    title: "Six identical queries",
    narrative: "The app sends **six identical queries**. The database does the same work six times.",
    insight: "The answer was the same every time, but the database has no way to know that.",
    code: "burst",
    active: ["app", "db"],
    packet: { edge: "app-db", label: "SELECT #1" },
    traffic: [2, 3, 4, 5, 6].map((n, i) => ({ edge: "app-db", label: `SELECT #${n}`, delay: (i + 1) * 0.15 })),
  });

  s.metric("latency", "200 ms", { tone: "warning", bar: 0.67 });
  s.step({
    title: "Queries wait in line",
    narrative: "The database can only run a few queries at once. The rest queue up, so the fourth visitor waits about **200 ms**.",
    insight: "Latency grows with traffic, even though nothing about the data changed.",
    code: "slow",
    active: ["db"],
    packet: { edge: "app-db", label: "slow row", tone: "warning", reverse: true },
  });

  s.patchInfra("db", { status: "down", load: 1 });
  s.prop("db", "running", "too many", "danger");
  s.metric("db load", "overloaded", { tone: "danger", bar: 1 }).metric("latency", "errors", { tone: "danger", bar: 1 });
  s.mem("database", "too many connections", "error");
  s.step({
    title: "The database is overloaded",
    narrative: "On a busy day it's thousands of visitors, not six. The database runs out of connections and starts refusing queries, so the whole site errors.",
    insight: "The database is the hardest part to scale, and here it's busy repeating work for nothing.",
    code: "overload",
    active: ["users", "app", "db"],
    packet: { edge: "app-db", label: "too many connections", tone: "danger", reverse: true },
    traffic: [{ edge: "users-app", label: "500 error", tone: "danger", reverse: true, delay: 0.5 }],
  });
  return s.steps;
}

export const cacheAside: PatternDefinition = {
  id: "cacheAside",
  name: "Cache-Aside with Redis",
  category: "caching",
  tagline: "Check the fast cache first, fall back to the database",
  intent: "Keep copies of popular reads in memory so most requests never reach the database.",
  controls: [
    { type: "toggle", key: "expire", label: "TTL expires", icon: "timer" },
    { type: "toggle", key: "update", label: "Profile is updated", icon: "reset" },
    { type: "toggle", key: "redisDown", label: "Redis goes down", icon: "power" },
  ],
  defaultConfig: { expire: false, update: false, redisDown: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 40], [42, 40], [82, 15], [82, 65]],
    edges: [[0, 1], [1, 2], [1, 3]],
  },
  snippets: () => import("./snippets/cacheAside"),
  anti: {
    title: "Every request hits the database",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "The same data is **read far more often than it changes**: profiles, product pages, settings.",
      "Database queries are slow or expensive and the database is becoming the bottleneck.",
      "Showing data that is a few seconds old is acceptable.",
    ],
    avoidWhen: [
      "Every read must see the latest write (account balances, stock counts at checkout): read the database instead.",
      "Data is mostly written and rarely read twice: the cache just fills up with copies nobody asks for.",
      "Traffic is small and the database is fast: a cache adds a moving part and stale-data bugs for little gain.",
    ],
    related: [
      { id: "loadBalancer", note: "More app servers mean more database queries. A shared cache keeps the database from becoming the next bottleneck." },
      { id: "proxy", note: "A caching proxy hides the cache *inside* the call; cache-aside keeps it visible in the app code." },
      { id: "cqrs", note: "CQRS takes the same idea further: a separate read model built for fast reads." },
      { id: "circuitBreaker", note: "Wrap Redis calls in a breaker so a dead cache fails fast and the app goes straight to the database." },
    ],
  },
  interview: {
    pitch:
      "With cache-aside, the app checks **Redis first**. On a hit it returns in about a millisecond; on a miss it reads the database, stores the result in Redis with a **TTL**, and returns. On writes it updates the database and **deletes** the key, so the next read refills fresh data. The cache is only a copy, so if Redis dies the app falls back to the database: slower, but correct.",
    followUps: [
      {
        level: "beginner",
        q: "What are a cache hit and a cache miss?",
        a: "A **hit** means Redis already has the data, so the answer comes back in about a millisecond. A **miss** means it doesn't, so the app asks the database and then saves a copy in Redis for the next reader.",
      },
      {
        level: "beginner",
        q: "If Redis is so fast, why not keep everything there?",
        a: "It keeps data in memory, which costs more than disk, and a copy can be lost. The database is the **source of truth**. Redis only holds copies of what people read most.",
      },
      {
        level: "experienced",
        q: "How do you avoid stale data?",
        a: "Update the database, then **delete** the key (don't overwrite it). Add a TTL as a safety net so anything missed is wrong for at most that long. For stricter needs, publish change events (CDC or an outbox) that invalidate keys across services.",
      },
      {
        level: "experienced",
        q: "What happens when Redis runs out of memory?",
        a: "Set `maxmemory` and an eviction policy. **allkeys-lru** drops the least recently used keys, which suits a cache well; `volatile-ttl` or `allkeys-lfu` are alternatives. Without a policy, Redis rejects new writes.",
      },
      {
        level: "experienced",
        q: "Cache-aside vs write-through?",
        a: "**Cache-aside**: the app reads and fills the cache lazily, so only data people actually read gets cached. **Write-through**: every write goes to the cache and the database together, so reads are always warm but you cache data nobody may read. Write-behind writes to the cache first and the database later: fast, but you can lose writes.",
      },
      {
        level: "senior",
        q: "A hot key expires and thousands of requests miss at once. What then?",
        a: "That's a **cache stampede** (thundering herd). Let one request rebuild the key while the rest wait or get the old value (a lock with `SET NX`, or request coalescing), add random jitter to TTLs, or refresh hot keys early before they expire.",
      },
    ],
    tradeoffs: [
      "Speed vs freshness: a longer TTL means more hits but older data.",
      "The first read of every key is a miss, so a cold or restarted cache briefly sends all traffic to the database.",
      "The app now owns cache logic (keys, TTLs, invalidation) in every place that reads or writes the data.",
    ],
    numbers: [
      "Redis GET on the same network: ~0.1–1 ms",
      "Database query: ~5–50 ms, much more under load",
      "Typical TTLs: 30 s – 10 min for user-facing data; hours for rarely-changing lookups",
      "A good hit rate for hot data: 90%+",
    ],
  },
  refactor: [
    {
      title: "Put Redis next to the app",
      narrative: "Start a Redis server and connect the app to it. Nothing reads from it yet.",
      insight: "Redis sits *beside* the database, not in front of it: the app decides when to use it.",
      code: "cache",
      add: ["redis"],
      wire: ["app-redis"],
    },
    {
      title: "Check the cache before the database",
      narrative: "Every read now asks Redis first. Only a miss goes on to the database.",
      insight: "Repeat reads of the same profile now cost about 1 ms instead of 50.",
      code: "lookup",
      add: ["app"],
    },
    {
      title: "On a miss, store the row with a TTL",
      narrative: "After reading the database, save the result in Redis for 60 seconds.",
      insight: "One query now serves everyone who asks in the next minute, so the database calms down.",
      code: "fill",
      add: ["db"],
    },
    {
      title: "On a write, delete the key",
      narrative: "Updates go to the database, then `DEL` the cached copy so the next read refills it.",
      insight: "Without invalidation, users would keep seeing old data until the TTL ran out.",
      code: "invalidate",
    },
  ],
};
