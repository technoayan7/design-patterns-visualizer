import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const ALGOS = ["mod", "ring"] as const;
type Algo = (typeof ALGOS)[number];

const SHARDS = ["s0", "s1", "s2", "s3"] as const;
type ShardId = (typeof SHARDS)[number];
const USERS = Array.from({ length: 12 }, (_, i) => i + 1);

/** Ring positions 0–359, same numbers as the code listings. */
const RING: Array<[number, ShardId]> = [[0, "s0"], [120, "s1"], [240, "s2"]];
const RING4: Array<[number, ShardId]> = [...RING, [330, "s3"]];
const ringPos = (id: number) => (id * 57) % 360;

function place(algo: Algo, id: number, shards: number): ShardId {
  if (algo === "mod") return SHARDS[id % shards];
  const ring = shards === 3 ? RING : RING4;
  const hit = ring.find(([point]) => point >= ringPos(id));
  return (hit ?? ring[0])[1];
}

function build(config: PatternConfig): SimStep[] {
  const algo: Algo = readString(config, "algo", ALGOS, "mod");
  const hot = readBool(config, "hot");
  const s = new Scene();

  const owners = (n: number) => {
    const map: Record<ShardId, number[]> = { s0: [], s1: [], s2: [], s3: [] };
    for (const id of USERS) map[place(algo, id, n)].push(id);
    return map;
  };
  const showOwners = (n: number, tone?: "accent" | "success") => {
    const map = owners(n);
    for (const id of SHARDS.slice(0, n)) {
      s.prop(id, "users", map[id].map((u) => `u${u}`).join(" ") || "—", tone);
      s.patchInfra(id, { load: 0.15 + map[id].length * 0.05 });
    }
  };

  s.infra("app", 0, 0, {
    caption: "app · shard router",
    title: "App",
    icon: "split",
    props: [{ key: "rule", value: algo === "mod" ? "user_id % 3" : "hash ring" }],
  });
  for (const id of SHARDS.slice(0, 3)) {
    s.infra(id, 0, 0, {
      caption: "users table · shard",
      title: `shard-${id.slice(1)}`,
      icon: "database",
      status: "up",
      props: [{ key: "users", value: "—" }],
      load: 0.1,
    });
    s.edge(`app-${id}`, "app", id);
  }

  s.mem("users table", "1.2 billion rows · 6 TB", "value");
  s.metric("shards", "3", { bar: 0.75 }).metric("keys moved", "0", { tone: "success" });
  s.step({
    title: "One table, three machines",
    narrative: "The `users` table is too big for one machine, so we split it into **3 shards**. Each shard is a normal database holding *some* of the users.",
    insight: "Each machine stores and serves only a third of the data, so together they go three times further.",
    code: "shards",
    active: ["s0", "s1", "s2"],
  });

  showOwners(3, "accent");
  const first = owners(3);
  s.step({
    title: algo === "mod" ? "Pick the shard with user_id % 3" : "Place users on a hash ring",
    narrative:
      algo === "mod"
        ? "The **shard key** is the user id. `user_id % 3` gives 0, 1 or 2: user 7 → shard-1, user 9 → shard-0."
        : "Picture a clock face from 0 to 359. Each shard sits at a point (0, 120, 240); a user's hash lands somewhere, and they belong to the **next shard clockwise**.",
    insight: "Same user id, same answer every time: the app always knows where a user lives without asking anyone.",
    code: algo === "mod" ? "route" : "ring",
    active: ["app", "s0", "s1", "s2"],
    packet: { edge: "app-s0", label: `u${first.s0[0]}` },
    traffic: [
      { edge: "app-s1", label: `u${first.s1[0]}`, delay: 0.2 },
      { edge: "app-s2", label: `u${first.s2[0]}`, delay: 0.4 },
      { edge: "app-s0", label: `u${first.s0[1]}`, delay: 0.6 },
    ],
  });

  const home7 = place(algo, 7, 3);
  s.mem("lookup", `user 7 → shard-${home7.slice(1)}`, "new");
  s.step({
    title: "A lookup touches one shard",
    narrative: `Loading user 7's profile goes straight to **shard-${home7.slice(1)}**. The other two shards never hear about it.`,
    insight: "Queries that include the shard key stay fast; queries without it (\"all users in India\") must ask every shard.",
    code: "lookup",
    active: ["app", home7],
    packet: { edge: `app-${home7}`, label: "SELECT user 7" },
    traffic: [{ edge: `app-${home7}`, label: "profile", tone: "success", reverse: true, delay: 0.5 }],
  });

  s.infra("s3", 0, 0, {
    caption: "users table · new shard",
    title: "shard-3",
    icon: "database",
    status: "up",
    props: [{ key: "users", value: "—" }],
    load: 0.05,
    tone: "accent",
  });
  s.edge("app-s3", "app", "s3");
  s.metric("shards", "4", { bar: 1 });
  s.step({
    title: "We outgrow 3 shards: add a 4th",
    narrative: "The shards fill up again, so we add **shard-3**. Now some users must move onto it. The question is: *how many?*",
    insight: "Adding a machine should move as little data as possible, because moving data is slow and risky.",
    code: "add",
    active: ["app", "s3"],
  });

  const before = owners(3);
  const after = owners(4);
  const moved = USERS.filter((u) => place(algo, u, 3) !== place(algo, u, 4));
  showOwners(4, "accent");
  for (const id of SHARDS) if (before[id].join() !== after[id].join()) s.prop(id, "users", after[id].map((u) => `u${u}`).join(" "), "warning");
  s.metric("keys moved", `${moved.length} of 12`, { tone: algo === "mod" ? "danger" : "success", bar: moved.length / 12 });
  s.mem("moved", moved.map((u) => `u${u}`).join(" "), algo === "mod" ? "error" : "new");
  const movePackets = moved.slice(0, 6).map((u, i) => ({
    edge: `app-${place(algo, u, 4)}`,
    label: `u${u}`,
    tone: algo === "mod" ? ("danger" as const) : ("warning" as const),
    delay: i * 0.15,
  }));
  if (algo === "mod") {
    s.prop("app", "rule", "user_id % 4", "warning");
    s.step({
      title: "hash % N: almost everyone moves",
      narrative: `Changing \`% 3\` to \`% 4\` changes the answer for **${moved.length} of 12** users, not just the ones shard-3 needs. User 7 now lives on shard-3, user 9 on shard-1…`,
      insight: "With modulo, changing N reshuffles about 3/4 of all data, which means terabytes copied between machines.",
      code: "mod",
      active: ["app", "s0", "s1", "s2", "s3"],
      packet: movePackets[0],
      traffic: movePackets.slice(1),
    });
    s.patchInfra("s0", { status: "busy", load: 0.9 }).patchInfra("s1", { status: "busy", load: 0.9 }).patchInfra("s2", { status: "busy", load: 0.9 });
    s.metric("p95 latency", "900 ms", { tone: "danger", bar: 0.8 });
    s.step({
      title: "Every shard is busy copying",
      narrative: "While the data moves, every shard is reading and writing users it's giving away. The app slows down for **everyone**.",
      insight: "This is why real systems never use plain `% N` when they expect to add machines.",
      code: "mod",
      active: ["s0", "s1", "s2", "s3"],
    });
    for (const id of SHARDS.slice(0, 3)) s.patchInfra(id, { status: "up", load: 0.15 + after[id].length * 0.05 });
    s.metric("p95 latency", "40 ms", { tone: "success", bar: 0.05 });
  } else {
    s.prop("app", "rule", "hash ring + shard-3 at 330", "success");
    s.step({
      title: "Hash ring: only the neighbour's users move",
      narrative: `shard-3 sits at point 330, between shard-2 (240) and shard-0 (360). Only users between 240 and 330 move: **${moved.length} of 12**. Everyone else stays put.`,
      insight: "With consistent hashing, adding a shard moves about 1/N of the data instead of almost all of it.",
      code: "ring",
      active: ["app", "s3"],
      packet: movePackets[0],
      traffic: movePackets.slice(1),
    });
    s.step({
      title: "The other shards barely notice",
      narrative: "shard-1 and shard-2 keep every user they had. Only shard-0 handed a few users over to shard-3.",
      insight: "Real systems give each machine many small points on the ring (**virtual nodes**) so the load evens out too.",
      code: "ring",
      active: ["s1", "s2"],
    });
  }

  if (hot) {
    const home = place(algo, 7, 4);
    s.patchInfra(home, { status: "busy", load: 1 });
    s.prop(home, "hot key", "u7: 50k reads/s", "danger");
    s.metric("hottest shard", `shard-${home.slice(1)} · 100%`, { tone: "danger", bar: 1 });
    s.mem("user 7", "a celebrity with 30M followers", "error");
    s.step({
      title: "A celebrity melts one shard",
      narrative: `User 7 becomes famous. Millions open their profile, and **every** one of those reads hits **shard-${home.slice(1)}**. The other shards sit idle.`,
      insight: "Sharding spreads *keys*, not *traffic*: one very hot key still lands on one machine.",
      code: "hot",
      active: ["app", home],
      packet: { edge: `app-${home}`, label: "u7", tone: "danger" },
      traffic: [0.15, 0.3, 0.45, 0.6, 0.75].map((delay) => ({ edge: `app-${home}`, label: "u7", tone: "danger" as const, delay })),
    });

    s.infra("cache", 0, 0, { caption: "redis · hot keys", title: "Cache", icon: "zap", status: "up", props: [{ key: "u7", value: "cached profile", tone: "success" }], load: 0.4 });
    s.edge("app-cache", "app", "cache", { label: "hot keys" });
    s.patchInfra(home, { status: "up", load: 0.3 });
    s.prop(home, "hot key", "u7: 50 reads/s", "success");
    s.metric("hottest shard", `shard-${home.slice(1)} · 30%`, { tone: "success", bar: 0.3 });
    s.step({
      title: "Fix: cache or split the hot key",
      narrative: "Serve user 7 from a **cache** in front of the shards. For hot *writes* (likes on one post), split the key into `post:7#1 … #10` and add them up when reading.",
      insight: "Find hot keys with per-key metrics, then cache reads or split writes across shards.",
      code: "hotfix",
      active: ["app", "cache"],
      packet: { edge: "app-cache", label: "u7", tone: "success" },
      traffic: [0.2, 0.4, 0.6].map((delay) => ({ edge: "app-cache", label: "u7", tone: "success" as const, delay })),
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("app", 0, 0, { caption: "app server", title: "App", icon: "server", props: [] });
  s.infra("s0", 0, 0, {
    caption: "postgres · the only one",
    title: "Database",
    icon: "database",
    status: "up",
    props: [
      { key: "users", value: "50 million" },
      { key: "disk", value: "1 / 4 TB" },
    ],
    load: 0.25,
  });
  s.edge("app-s0", "app", "s0", { label: "every query" });

  s.metric("disk", "25%", { tone: "success", bar: 0.25 }).metric("p95 latency", "15 ms", { tone: "success", bar: 0.05 });
  s.step({
    title: "One huge table on one machine",
    narrative: "Every user lives in a single `users` table on **one database server**.",
    insight: "Easy to query, but the whole app is now limited by what one machine can hold and do.",
    code: "one",
    active: ["app", "s0"],
  });

  s.prop("s0", "users", "800 million", "warning").prop("s0", "disk", "3.6 / 4 TB", "warning");
  s.patchInfra("s0", { load: 0.9 });
  s.metric("disk", "90%", { tone: "warning", bar: 0.9 });
  s.step({
    title: "The table keeps growing",
    narrative: "Sign-ups never stop. The table grows to **800 million rows** and the disk is 90% full.",
    insight: "Data grows forever; one machine's disk does not.",
    code: "grow",
    active: ["s0"],
    packet: { edge: "app-s0", label: "INSERT", tone: "warning" },
  });

  s.patchInfra("s0", { status: "busy" });
  s.metric("p95 latency", "1.8 s", { tone: "danger", bar: 0.9 });
  s.step({
    title: "Queries slow down",
    narrative: "Indexes no longer fit in memory, so lookups hit the disk. A profile page that took 15 ms now takes **1.8 s**.",
    insight: "A bigger machine buys a few months, then you hit the biggest one money can buy.",
    code: "slow",
    active: ["app", "s0"],
    packet: { edge: "app-s0", label: "slow…", tone: "warning", reverse: true },
  });

  s.patchInfra("s0", { status: "down", load: 1 });
  s.prop("s0", "disk", "4 / 4 TB", "danger");
  s.metric("disk", "100%", { tone: "danger", bar: 1 }).metric("sign-ups", "failing", { tone: "danger", bar: 1 });
  s.step({
    title: "The disk is full",
    narrative: "The disk fills up and the database **refuses every write**. Nobody can sign up or post.",
    insight: "One machine's limit has become the whole app's limit.",
    code: "full",
    active: ["s0"],
    packet: { edge: "app-s0", label: "disk full ✗", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const sharding: PatternDefinition = {
  id: "sharding",
  name: "Sharding & Consistent Hashing",
  category: "databases",
  tagline: "Split one huge table across machines by a key",
  intent: "Split data across several databases by a shard key, and use consistent hashing so adding a machine moves as little data as possible.",
  controls: [
    {
      type: "select",
      key: "algo",
      label: "Placement",
      options: [
        { value: "mod", label: "hash % N", icon: "partition" },
        { value: "ring", label: "Consistent hashing", icon: "reset" },
      ],
    },
    { type: "toggle", key: "hot", label: "Celebrity user", icon: "flame" },
  ],
  defaultConfig: { algo: "mod", hot: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[12, 50], [80, 12], [80, 37], [80, 62], [80, 87]],
    edges: [[0, 1], [0, 2], [0, 3], [0, 4]],
  },
  snippets: () => import("./snippets/sharding"),
  anti: {
    title: "One huge table on one machine",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "The data no longer fits on one machine, or **writes** are more than one database can handle.",
      "Most queries include one natural key (user id, tenant id, order id) you can split by.",
      "You expect to keep adding machines: use **consistent hashing** so each addition moves only a slice of the data.",
    ],
    avoidWhen: [
      "One database still copes: try indexes, read replicas and caching first. Sharding is hard to undo.",
      "Many queries join or filter across all users (reports, global search): every shard has to be asked.",
      "You need transactions that span many keys: cross-shard transactions are slow and complex.",
    ],
    related: [
      { id: "dbReplication", note: "Replicas copy the same data to scale reads; shards split it to scale writes and storage. Big systems do both." },
      { id: "kafkaGroups", note: "Kafka partitions are shards of a topic, picked by `hash(key) % partitions`." },
      { id: "cacheAside", note: "A cache in front absorbs hot keys that would overload one shard." },
      { id: "loadBalancer", note: "Consistent hashing is also a load-balancing strategy when the same key should hit the same server." },
    ],
  },
  interview: {
    pitch:
      "When one database can't hold the data or take the writes, I'd **shard** it: split the table across several databases by a **shard key**, like user id. The app hashes the key to find the shard, so a lookup touches one machine. To add shards without reshuffling everything, I'd use **consistent hashing** with virtual nodes, so adding a machine moves only about 1/N of the keys.",
    followUps: [
      {
        level: "beginner",
        q: "Sharding vs replication: what's the difference?",
        a: "**Replication** keeps the *same* data on several machines, which helps with reads and crashes. **Sharding** puts *different* data on each machine, which helps when there's too much data or too many writes for one. Big systems use both.",
      },
      {
        level: "experienced",
        q: "How do you choose the shard key?",
        a: "Pick a key that most queries include and that spreads evenly: user id, tenant id. Avoid keys like country or date that create **hot shards**. Range keys make range scans easy but hot-spot on recent data; hash keys spread load but lose range scans.",
      },
      {
        level: "experienced",
        q: "Why not just `hash(key) % N`?",
        a: "Changing N changes almost every key's shard: going from 3 to 4 moves ~3/4 of the data. A **hash ring** only moves the keys between the new node and its neighbour, ~1/N. Many systems instead pre-split into many fixed partitions (e.g. 1024) and move whole partitions.",
      },
      {
        level: "experienced",
        q: "What about queries across shards?",
        a: "Scatter-gather: ask every shard and merge. Keep these rare, or keep a separate index (search engine, analytics warehouse) built from all shards.",
      },
      {
        level: "senior",
        q: "How do you handle a hot key, like a celebrity?",
        a: "Cache it in front of the shards for reads. For writes, split the key (`post:7#1…#10`) and add up on read. Detect them with per-key metrics.",
      },
    ],
    tradeoffs: [
      "More shards = more capacity, but cross-shard joins and transactions get hard.",
      "Hash sharding spreads load evenly; range sharding keeps ranges together but creates hot spots.",
      "Consistent hashing cuts data movement when scaling, at the cost of a bit more routing logic.",
    ],
    numbers: [
      "`% N` from 3 → 4 shards: ~75% of keys move. Hash ring: ~25%",
      "Virtual nodes: typically 100–200 points per machine on the ring",
      "A single Postgres node is comfortable up to a few TB",
    ],
  },
  refactor: [
    {
      title: "Split the table into three shards",
      narrative: "Start two more database machines. Each will hold a third of the users.",
      insight: "Storage and write capacity now grow with the number of machines.",
      code: "shards",
      add: ["s0", "s1", "s2"],
      wire: ["app-s1", "app-s2"],
    },
    {
      title: "Route by the user id",
      narrative: "The app computes the shard from the user id, so every lookup goes to exactly one shard.",
      insight: "No central lookup table is needed: the key itself says where the data lives.",
      code: "route",
    },
    {
      title: "Put the shards on a hash ring",
      narrative: "Instead of `% N`, give each shard a point on a ring and send each key to the next shard clockwise.",
      insight: "Now a new shard only takes keys from its neighbour.",
      code: "ring",
    },
    {
      title: "Add a fourth shard when you need it",
      narrative: "When the shards fill up, add another machine and move only the keys it takes over.",
      insight: "Growing the cluster becomes routine instead of a big migration.",
      code: "add",
      add: ["s3"],
      wire: ["app-s3"],
    },
  ],
};
