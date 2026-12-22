import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const REPLICAS = ["r1", "r2"] as const;

function build(config: PatternConfig): SimStep[] {
  const lag = readBool(config, "lag");
  const fail = readBool(config, "fail");
  const s = new Scene();

  s.infra("users", 0, 0, { caption: "clients", title: "Users", icon: "users", props: [{ key: "profile", value: "name: Ayan" }] });
  s.infra("app", 0, 0, {
    caption: "app server",
    title: "App",
    icon: "server",
    props: [
      { key: "writes →", value: "leader" },
      { key: "reads →", value: "replicas" },
    ],
  });
  s.infra("leader", 0, 0, {
    caption: "postgres · leader",
    title: "Leader DB",
    icon: "database",
    status: "up",
    props: [
      { key: "name", value: "Ayan" },
      { key: "role", value: "writes" },
    ],
    load: 0.15,
  });
  REPLICAS.forEach((id, i) => {
    s.infra(id, 0, 0, {
      caption: "postgres · read replica",
      title: `Replica ${i + 1}`,
      icon: "database",
      status: "up",
      props: [
        { key: "name", value: "Ayan" },
        { key: "behind by", value: "0 s" },
      ],
      load: 0.1,
    });
    s.edge(`leader-${id}`, "leader", id, { label: "change stream" });
  });
  s.edge("users-app", "users", "app");
  s.edge("app-leader", "app", "leader", { label: "writes" });
  for (const id of REPLICAS) s.edge(`app-${id}`, "app", id, { label: "reads" });

  s.mem("leader", "Leader DB (all writes)", "ref").mem("replicas", "[Replica 1, Replica 2]", "ref");
  s.metric("replication", "async", { tone: "accent" }).metric("read share", "0 / 0 / 0");
  s.step({
    title: "One leader, two read replicas",
    narrative: "The app talks to three copies of the same database. **One leader** accepts writes; two **replicas** keep a copy and answer reads.",
    insight: "Most apps read far more than they write, so extra read-only copies take most of the load off one machine.",
    code: "setup",
    active: ["leader", ...REPLICAS],
  });

  s.prop("users", "profile", "rename → Ayan A.", "accent").prop("leader", "name", "Ayan A.", "accent");
  s.mem("pending changes", "[name = Ayan A.]", "new");
  s.step({
    title: "Writes go to the leader",
    narrative: "Ayan changes his profile name. The app sends the `UPDATE` to the **leader**, and only the leader.",
    insight: "One machine decides the order of all writes, so two copies can never disagree about what happened first.",
    code: "write",
    active: ["users", "app", "leader"],
    packet: { edge: "users-app", label: "rename" },
    traffic: [{ edge: "app-leader", label: "UPDATE users", delay: 0.5 }],
  });

  s.prop("r1", "behind by", "0.1 s", "warning").prop("r2", "behind by", "0.1 s", "warning");
  s.step({
    title: "The leader says OK right away",
    narrative: "The leader saves the change and answers **200 OK** without waiting for the replicas. That is **asynchronous** replication.",
    insight: "Writes stay fast, but for a moment the replicas hold an older copy.",
    code: "async",
    active: ["leader", "app"],
    packet: { edge: "app-leader", label: "200 OK", tone: "success", reverse: true },
    traffic: [{ edge: "users-app", label: "saved ✓", tone: "success", reverse: true, delay: 0.5 }],
  });

  for (const id of REPLICAS) s.prop(id, "name", "Ayan A.", "success").prop(id, "behind by", "0 s", "success");
  s.free("pending changes");
  s.step({
    title: "The leader streams changes to the replicas",
    narrative: "Every change the leader makes is written to a log and **streamed** to both replicas, which replay it in the same order.",
    insight: "Replicas are just followers replaying the leader's diary of changes.",
    code: "replicate",
    active: ["leader", ...REPLICAS],
    packet: { edge: "leader-r1", label: "name = Ayan A.", tone: "success" },
    traffic: [{ edge: "leader-r2", label: "name = Ayan A.", tone: "success", delay: 0.2 }],
  });

  s.prop("users", "profile", "reading feeds", "accent");
  s.patchInfra("r1", { load: 0.45 }).patchInfra("r2", { load: 0.45 });
  s.metric("read share", "leader 0 · r1 3 · r2 3", { bar: 0.5 });
  s.step({
    title: "Reads are spread across replicas",
    narrative: "Six people open their feed. The app sends the `SELECT`s to the replicas in turn, so the leader doesn't see any of them.",
    insight: "Reads scale out: add a replica, get more read capacity.",
    code: "read",
    active: ["users", "app", ...REPLICAS],
    packet: { edge: "users-app", label: "6 reads" },
    traffic: [
      { edge: "app-r1", label: "SELECT", delay: 0.3 },
      { edge: "app-r2", label: "SELECT", delay: 0.4 },
      { edge: "app-r1", label: "SELECT", delay: 0.6 },
      { edge: "app-r2", label: "SELECT", delay: 0.7 },
    ],
  });

  s.metric("leader CPU", "15%", { tone: "success", bar: 0.15 });
  s.step({
    title: "The leader only does the writing",
    narrative: "With 90% of queries being reads, the leader sits at **15% CPU** while the replicas share the reading.",
    insight: "Replication buys read capacity and spare copies; it does not make writes faster, since every write still hits the leader.",
    code: "read",
    active: ["leader", ...REPLICAS],
  });

  if (lag) {
    s.prop("leader", "name", "Ayan Ahmad", "accent");
    s.prop("r2", "behind by", "3 s", "danger").patchInfra("r2", { status: "busy", load: 0.85 });
    s.prop("users", "profile", "sees: Ayan A. ✗", "danger");
    s.mem("pending changes", "[name = Ayan Ahmad] (r2 is 3 s behind)", "error");
    s.metric("replica lag", "3 s", { tone: "danger", bar: 0.6 });
    s.step({
      title: "Replication lag: the old name comes back",
      narrative: "Ayan renames himself to **Ayan Ahmad** and the page reloads. That read lands on **Replica 2**, which is 3 seconds behind, so he sees his **old name**.",
      insight: "Async replicas are *eventually* consistent: right after a write, a replica may not have it yet.",
      code: "lag",
      active: ["users", "app", "r2"],
      packet: { edge: "app-r2", label: "SELECT name" },
      traffic: [{ edge: "app-r2", label: "Ayan A. (stale)", tone: "danger", reverse: true, delay: 0.5 }],
    });

    s.prop("app", "reads →", "leader for 5 s after you write", "success");
    s.prop("users", "profile", "sees: Ayan Ahmad ✓", "success");
    s.step({
      title: "Fix: read your own writes from the leader",
      narrative: "For a few seconds after **you** write, the app sends **your** reads to the leader. Everyone else keeps reading from replicas.",
      insight: "Users mostly notice stale data about themselves, so this cheap rule hides lag where it hurts.",
      code: "ryow",
      active: ["users", "app", "leader"],
      packet: { edge: "app-leader", label: "SELECT name" },
      traffic: [{ edge: "app-leader", label: "Ayan Ahmad ✓", tone: "success", reverse: true, delay: 0.5 }],
    });
    s.prop("r2", "behind by", "0 s", "success").prop("r2", "name", "Ayan Ahmad", "success").patchInfra("r2", { status: "up", load: 0.45 });
    s.free("pending changes");
    s.metric("replica lag", "0 s", { tone: "success", bar: 0 });
  }

  if (fail) {
    s.patchInfra("leader", { status: "down", load: 0 });
    s.mem("leader", "unreachable", "error");
    s.mem("unreplicated", "1 write (name = Ayan K.)", "error");
    s.metric("writes", "failing", { tone: "danger", bar: 1 });
    s.step({
      title: "The leader dies",
      narrative: "The leader's machine crashes just after accepting one last write that **hadn't reached** the replicas yet. Reads still work; writes fail.",
      insight: "Replicas keep the site readable, but someone must become the new leader before anyone can write.",
      code: "fail",
      active: ["leader"],
      packet: { edge: "app-leader", label: "UPDATE ✗", tone: "danger" },
    });

    s.unedge("leader-r1").unedge("leader-r2").unedge("app-leader");
    s.patchInfra("r1", { title: "Replica 1 → Leader", caption: "postgres · new leader", load: 0.4 });
    s.prop("r1", "role", "writes", "success");
    s.edge("r1-r2", "r1", "r2", { label: "change stream" });
    s.prop("app", "writes →", "Replica 1", "success");
    s.mem("leader", "Replica 1 (promoted)", "new");
    s.mem("unreplicated", "lost: name = Ayan K.", "error");
    s.metric("writes", "OK", { tone: "success", bar: 0 });
    s.step({
      title: "Failover: a replica is promoted",
      narrative: "The most up-to-date replica is **promoted** to leader, Replica 2 follows it, and the app reconnects. The write that never left the old leader is **lost**.",
      insight: "Async replication trades a few seconds of possible data loss for fast writes; use sync replication where losing a write is not OK.",
      code: "promote",
      active: ["app", "r1", "r2"],
      packet: { edge: "app-r1", label: "UPDATE", tone: "success" },
      traffic: [{ edge: "r1-r2", label: "stream", tone: "success", delay: 0.4 }],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("users", 0, 0, { caption: "clients", title: "Users", icon: "users", props: [{ key: "requests", value: "0" }] });
  s.infra("app", 0, 0, { caption: "app server", title: "App", icon: "server", props: [] });
  s.infra("leader", 0, 0, {
    caption: "postgres · the only one",
    title: "Database",
    icon: "database",
    status: "up",
    props: [{ key: "queries / s", value: "200" }],
    load: 0.3,
  });
  s.edge("users-app", "users", "app");
  s.edge("app-leader", "app", "leader", { label: "every read + write" });

  s.metric("DB CPU", "30%", { tone: "success", bar: 0.3 }).metric("p95 latency", "20 ms", { tone: "success", bar: 0.05 });
  s.step({
    title: "One database does everything",
    narrative: "Every read and every write goes to **one database machine**. At first that's fine.",
    insight: "Simple, but this machine is now both the bottleneck and the single point of failure.",
    code: "one",
    active: ["app", "leader"],
  });

  s.prop("users", "requests", "10×", "warning").prop("leader", "queries / s", "2,000", "warning");
  s.patchInfra("leader", { load: 0.8, status: "busy" });
  s.metric("DB CPU", "80%", { tone: "warning", bar: 0.8 });
  s.step({
    title: "Traffic grows, all of it hits one box",
    narrative: "The app gets popular. Feeds, searches and profile pages all send their `SELECT`s to the same machine as the writes.",
    insight: "Reads and writes fight over the same CPU and disk.",
    code: "all",
    active: ["users", "app", "leader"],
    packet: { edge: "users-app", label: "burst" },
    traffic: [
      { edge: "app-leader", label: "SELECT", delay: 0.3 },
      { edge: "app-leader", label: "SELECT", delay: 0.5 },
      { edge: "app-leader", label: "UPDATE", delay: 0.7 },
    ],
  });

  s.patchInfra("leader", { load: 1 });
  s.metric("DB CPU", "100%", { tone: "danger", bar: 1 }).metric("p95 latency", "2.5 s", { tone: "danger", bar: 0.9 });
  s.step({
    title: "CPU at 100%, everything slows",
    narrative: "Queries queue up. Pages that took 20 ms now take **2.5 seconds**, even simple ones.",
    insight: "A bigger machine only moves the ceiling, and the biggest one is very expensive.",
    code: "slow",
    active: ["leader"],
    packet: { edge: "app-leader", label: "slow…", tone: "warning", reverse: true },
  });

  s.patchInfra("leader", { status: "down", load: 0 });
  s.mem("database", "down", "error");
  s.metric("errors", "100%", { tone: "danger", bar: 1 });
  s.step({
    title: "The database goes down",
    narrative: "The machine runs out of memory and restarts. There is **no other copy**, so every page fails until it is back.",
    insight: "One database is a single point of failure, and if its disk dies, the data goes with it.",
    code: "down",
    active: ["users", "leader"],
    packet: { edge: "app-leader", label: "connection refused", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const dbReplication: PatternDefinition = {
  id: "dbReplication",
  name: "Database Replication",
  category: "databases",
  tagline: "One leader takes the writes, replicas share the reads",
  intent: "Keep copies of the database on several machines: one leader accepts writes and streams them to read replicas.",
  controls: [
    { type: "toggle", key: "lag", label: "Replication lag", icon: "timer" },
    { type: "toggle", key: "fail", label: "Leader fails", icon: "power" },
  ],
  defaultConfig: { lag: false, fail: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 45], [34, 45], [62, 15], [88, 45], [88, 80]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4]],
  },
  snippets: () => import("./snippets/dbReplication"),
  anti: {
    title: "One database does everything",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Your app is **read-heavy** (feeds, product pages, dashboards) and one database is running out of CPU.",
      "You need a spare copy ready to take over if the main database dies.",
      "Reports and analytics queries should run on a replica so they don't slow down users.",
    ],
    avoidWhen: [
      "The bottleneck is **writes**: every write still lands on the one leader. Look at sharding instead.",
      "Every read must see the latest write (bank balance right after a transfer): read from the leader or use sync replication.",
      "A small app that one database handles easily: replicas add lag, failover and monitoring to worry about.",
    ],
    related: [
      { id: "sharding", note: "Replication copies the *same* data to scale reads; sharding *splits* the data to scale writes and storage." },
      { id: "capTheorem", note: "Async replicas are the everyday example of choosing availability and speed over strict consistency." },
      { id: "cacheAside", note: "A cache in front of the database takes even more reads off it, with the same staleness questions." },
      { id: "cqrs", note: "CQRS takes the read/write split further: separate models, often separate databases." },
    ],
  },
  interview: {
    pitch:
      "I'd use **leader–follower replication**: all writes go to one leader, which streams its change log to read replicas. Reads are spread across the replicas, so read capacity grows by adding machines, and a replica can be **promoted** if the leader dies. The cost is **replication lag**: replicas can be a little behind, so I'd route a user's reads to the leader for a few seconds after they write.",
    followUps: [
      {
        level: "beginner",
        q: "Why keep more than one copy of a database?",
        a: "For two reasons. If one machine dies, another has the data. And many people can read at the same time, because the reads are spread over the copies.",
      },
      {
        level: "beginner",
        q: "Why do all writes go to one leader?",
        a: "So there's one clear order of changes. If two copies accepted different changes to the same row, they'd have to work out who is right. One leader avoids that.",
      },
      {
        level: "experienced",
        q: "Sync or async replication?",
        a: "**Async**: the leader answers before replicas confirm. Fast, but a crash can lose the last few writes. **Sync**: wait for a replica to confirm. No loss, but slower and a slow replica blocks writes. Common middle ground: **semi-sync**, one replica sync and the rest async.",
      },
      {
        level: "experienced",
        q: "How do you handle replication lag?",
        a: "**Read-your-writes**: send a user's reads to the leader for a few seconds after they write (or until the replica has caught up to their write's position). Also **monotonic reads**: pin a user to one replica so they never see time go backwards.",
      },
      {
        level: "senior",
        q: "What happens when the leader dies?",
        a: "Failover: detect it (missed heartbeats), **promote** the most up-to-date replica, point the app and other replicas at it. Watch out for **split brain**: if the old leader comes back thinking it's still leader, fence it off.",
      },
      {
        level: "senior",
        q: "What about multi-leader or leaderless?",
        a: "Multi-leader (one leader per region) and leaderless (Cassandra, DynamoDB) accept writes in many places, so they must resolve conflicts. Single leader is the default because it's the simplest to reason about.",
      },
    ],
    tradeoffs: [
      "More replicas = more read capacity and spares, but more lag to watch and more machines to pay for.",
      "Async = fast writes, possible data loss on failover. Sync = no loss, slower writes.",
      "Replication never scales writes: when the leader is the bottleneck, shard.",
    ],
    numbers: [
      "Typical replica lag inside one region: under 1 s, spikes to seconds under heavy writes",
      "Read-heavy web apps: often 90%+ reads",
      "Automatic failover (e.g. AWS RDS Multi-AZ): about 1–2 minutes",
    ],
  },
  refactor: [
    {
      title: "Add two read replicas",
      narrative: "Start two more database machines as **replicas** of the existing one, which becomes the leader.",
      insight: "You now have spare copies of the data on other machines.",
      code: "setup",
      add: ["leader", "r1", "r2"],
      wire: ["leader-r1", "leader-r2"],
    },
    {
      title: "Stream every change from the leader",
      narrative: "The leader ships its change log to both replicas, which replay it in order.",
      insight: "Replicas stay a fraction of a second behind the leader.",
      code: "replicate",
    },
    {
      title: "Send reads to the replicas",
      narrative: "The app keeps sending writes to the leader but spreads `SELECT`s across the replicas.",
      insight: "Most of the load moves off the leader, and adding a replica adds read capacity.",
      code: "read",
      wire: ["app-r1", "app-r2"],
    },
    {
      title: "Read your own writes from the leader",
      narrative: "Right after a user writes, their reads go to the leader for a few seconds.",
      insight: "This hides replication lag from the one person most likely to notice it.",
      code: "ryow",
    },
  ],
};
