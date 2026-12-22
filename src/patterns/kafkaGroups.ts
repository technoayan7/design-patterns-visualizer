import { Scene, readBool, readString } from "./scene";
import type { Packet, PatternConfig, PatternDefinition, SimStep } from "./types";

type PacketInput = Omit<Packet, "edgeId" | "tone"> & { edge: string; tone?: Packet["tone"] };

const COUNTS = ["1", "2", "3", "4"] as const;
type Count = (typeof COUNTS)[number];

const PARTS = ["p0", "p1", "p2"] as const;
type Part = (typeof PARTS)[number];
const CONSUMERS = ["c1", "c2", "c3", "c4"] as const;
type Cid = (typeof CONSUMERS)[number];
const NAME: Record<Cid, string> = { c1: "email-1", c2: "email-2", c3: "email-3", c4: "email-4" };

/** Same toy hash as the code listings: sum of the key's bytes % 3 (real Kafka uses murmur2). */
function partitionOf(key: string): Part {
  let sum = 0;
  for (const ch of key) sum += ch.charCodeAt(0);
  return PARTS[sum % PARTS.length];
}

/** Round robin, like the listings: partition i goes to consumer i % n. */
function deal(consumers: Cid[]): Record<Part, Cid> {
  return { p0: consumers[0 % consumers.length], p1: consumers[1 % consumers.length], p2: consumers[2 % consumers.length] };
}

function build(config: PatternConfig): SimStep[] {
  const n = Number(readString<Count>(config, "consumers", COUNTS, "3"));
  const crash = readBool(config, "crash");
  const members = CONSUMERS.slice(0, n);
  const s = new Scene();

  const log: Record<Part, string[]> = { p0: [], p1: [], p2: [] };
  const position: Record<Part, number> = { p0: 0, p1: 0, p2: 0 };
  const committed: Record<Part, number> = { p0: 0, p1: 0, p2: 0 };
  const emailed: Record<Cid, number> = { c1: 0, c2: 0, c3: 0, c4: 0 };
  let owner: Partial<Record<Part, Cid>> = {};
  let total = 0;

  const lag = () => PARTS.reduce((sum, p) => sum + log[p].length - committed[p], 0);
  const showLag = () => {
    const l = lag();
    s.metric("consumer lag", l, { tone: l === 0 ? "success" : l > 4 ? "warning" : "accent", bar: Math.min(1, l / 10) });
  };
  const showLog = (p: Part) => {
    const tail = log[p].slice(-3).join(" ");
    s.prop(p, "log", log[p].length > 3 ? `… ${tail}` : tail || "empty", "accent").prop(p, "next", log[p].length);
  };
  const write = (orders: string[]): PacketInput[] =>
    orders.map((order, i) => {
      const p = partitionOf(order.split("#")[0]);
      log[p].push(order);
      showLog(p);
      return { edge: `shop-${p}`, label: order, delay: i * 0.14 };
    });
  const owns = (c: Cid) => PARTS.filter((p) => owner[p] === c);
  const assign = (consumers: Cid[]) => {
    for (const p of PARTS) if (owner[p]) s.unedge(`${p}-${owner[p]}`);
    owner = deal(consumers);
    for (const p of PARTS) s.edge(`${p}-${owner[p]}`, p, owner[p]!);
    for (const c of members) {
      const mine = owns(c);
      if (mine.length) s.prop(c, "owns", mine.join(", "), "accent");
      else s.prop(c, "owns", consumers.includes(c) ? "nothing (idle)" : "—", consumers.includes(c) ? "warning" : "danger");
    }
    s.mem("assignment", PARTS.map((p) => `${p} → ${NAME[owner[p]!]}`).join(" · "), "new");
  };
  /** The owner reads everything after its position; returns one packet per partition that had news. */
  const read = (parts: Part[]): PacketInput[] =>
    parts.flatMap((p, i) => {
      const c = owner[p]!;
      const fresh = log[p].slice(position[p]);
      if (!fresh.length) return [];
      position[p] = log[p].length;
      emailed[c] += fresh.length;
      total += fresh.length;
      s.prop(c, "emailed", emailed[c], "accent").patchInfra(c, { load: Math.min(0.95, 0.1 + emailed[c] * 0.09) });
      return [{ edge: `${p}-${c}`, label: fresh.length > 1 ? `${fresh[0]} +${fresh.length - 1}` : fresh[0], delay: i * 0.25 }];
    });
  const commit = (parts: Part[]): PacketInput[] =>
    parts.flatMap((p, i) => {
      if (committed[p] === position[p]) return [];
      committed[p] = position[p];
      s.prop(p, "committed", committed[p], "success");
      return [{ edge: `${p}-${owner[p]}`, label: `commit ${committed[p]}`, tone: "success" as const, reverse: true, delay: i * 0.2 }];
    });

  // ---- the stage: one producer, one topic with three partitions ----
  s.infra("shop", 0, 0, { caption: "producer", title: "order-service", icon: "cart", props: [{ key: "sent", value: "0" }] });
  s.group("orders", { title: "topic: orders", members: [...PARTS], icon: "layers" });
  for (const p of PARTS) {
    s.infra(p, 0, 0, {
      caption: "partition",
      title: `orders-${p.slice(1)}`,
      icon: "partition",
      props: [
        { key: "log", value: "empty" },
        { key: "next", value: "0" },
        { key: "committed", value: "0" },
      ],
    });
    s.edge(`shop-${p}`, "shop", p, p === "p1" ? { label: "key = customer" } : {});
  }
  s.mem("topic", "orders · 3 partitions", "ref");
  s.metric("consumer lag", "0", { tone: "success", bar: 0 });
  s.step({
    title: "One topic, three partitions",
    narrative: "The shop's **order-service** publishes an *order placed* event for every order. Kafka stores them in the topic `orders`, split into **3 partitions**: three separate, append-only logs.",
    insight: "Partitions are how Kafka scales: each one can live on a different machine and be read by a different worker.",
    code: "topic",
    active: ["shop", ...PARTS],
  });

  const hashes = (["ana", "ben", "eve"] as const).map((k) => `${k} → ${partitionOf(k).slice(1)}`).join(" · ");
  s.mem("hash(key) % 3", hashes);
  s.prop("shop", "sent", 1, "accent");
  const first = write(["ana#1"]);
  s.step({
    title: "The key picks the partition",
    narrative: `Ana places an order. The message key is her customer id, and Kafka computes \`hash("ana") % 3 = ${partitionOf("ana").slice(1)}\`, so it goes to **orders-${partitionOf("ana").slice(1)}**.`,
    insight: "No key means Kafka spreads messages around freely. A key says: these messages belong together.",
    code: "key",
    active: ["shop", partitionOf("ana")],
    packet: first[0],
  });

  s.prop("shop", "sent", 4, "accent");
  const more = write(["ben#1", "eve#1", "ana#2"]);
  showLag();
  s.step({
    title: "Same customer, same partition",
    narrative: `Ben and Eve order too, and Ana orders again. **ana#2** lands right behind **ana#1** in orders-${partitionOf("ana").slice(1)}, because the same key always gives the same partition.`,
    insight: "Kafka keeps order **within a partition** only. Keying by customer means one customer's events are never shuffled.",
    code: "send",
    active: ["shop", ...PARTS],
    packet: more[0],
    traffic: more.slice(1),
  });

  // ---- the consumer group joins ----
  s.group("email-service", { title: "consumer group: email-service", members: [...members], icon: "mail" });
  for (const c of members) {
    s.infra(c, 0, 0, { caption: "consumer", title: NAME[c], icon: "server", status: "up", props: [{ key: "owns", value: "—" }, { key: "emailed", value: "0" }], load: 0.08 });
  }
  assign(members);
  s.metric("busy consumers", `${Math.min(n, 3)} of ${n}`, { tone: n > 3 ? "warning" : "accent", bar: Math.min(n, 3) / 3 });
  const split: Record<number, string> = {
    1: "Only **email-1** is running, so it owns **all three** partitions.",
    2: "Two consumers, three partitions: **email-1** gets orders-0 and orders-2, **email-2** gets orders-1.",
    3: "Three consumers, three partitions: **one each**. This is the sweet spot.",
    4: "Four consumers, three partitions: email-1, 2 and 3 get one each, and **email-4 gets nothing**.",
  };
  s.step({
    title: n > 1 ? `${n} consumers join the group` : "1 consumer joins the group",
    narrative: `The **email-service** consumers join one consumer group. Kafka splits the partitions between them. ${split[n]}`,
    insight: "Inside a group, each partition has **exactly one** owner, so no two consumers ever handle the same message.",
    code: "assign",
    active: [...members],
  });

  if (n === 4) {
    s.patchInfra("c4", { status: "busy", load: 0 });
    s.step({
      title: "email-4 sits idle",
      narrative: "There is no fourth partition to give email-4, so it just waits as a **hot spare**. Adding more consumers than partitions adds no speed.",
      insight: "Max parallelism in a group = number of partitions. Want 4 workers busy? Create the topic with 4 or more partitions.",
      code: "assign",
      active: ["c4"],
    });
  }

  const firstRead = read([...PARTS]);
  s.metric("emails sent", total, { tone: "accent" });
  s.step({
    title: "Each consumer reads its own partitions",
    narrative: "Every consumer pulls new messages from the partitions it owns and sends a confirmation email for each one. Ana gets **ana#1, then ana#2**, in order.",
    insight: "Consumers *pull* at their own pace. Kafka doesn't push or wait for them.",
    code: "poll",
    active: [...members],
    packet: firstRead[0],
    traffic: firstRead.slice(1),
  });

  const firstCommit = commit([...PARTS]);
  showLag();
  s.mem("committed offsets", PARTS.map((p) => `${p}: ${committed[p]}`).join(" · "), "new");
  s.step({
    title: "Commit the offsets",
    narrative: "After sending the emails, each consumer tells Kafka *\"I'm done up to here\"*: it **commits its offset** for each partition. Lag (messages written but not yet committed) drops to **0**.",
    insight: "The committed offset is a bookmark. If a consumer restarts, it continues from the bookmark, not from the start.",
    code: "commit",
    active: [...members, ...PARTS],
    packet: firstCommit[0],
    traffic: firstCommit.slice(1),
  });

  s.prop("shop", "sent", 10, "accent");
  const rush = write(["ana#3", "ben#2", "eve#2", "ana#4", "ben#3", "eve#3"]);
  showLag();
  s.step({
    title: "Lunch rush: six orders at once",
    narrative: "Six orders arrive in a burst, two per partition. Lag jumps to **6**: the emails haven't gone out yet.",
    insight: "Lag is the number to watch. Growing lag means consumers can't keep up.",
    code: "send",
    active: ["shop", ...PARTS],
    packet: rush[0],
    traffic: rush.slice(1),
  });

  if (crash) {
    const hot = partitionOf("ana");
    const victim = owner[hot]!;
    const lost = read([hot]);
    s.patchInfra(victim, { status: "down", load: 0 });
    s.metric("emails sent", total, { tone: "accent" });
    s.mem(NAME[victim], `emailed ana#3, ana#4, then crashed before committing`, "error");
    s.step({
      title: `${NAME[victim]} crashes before committing`,
      narrative: `${NAME[victim]} reads **ana#3** and **ana#4** from orders-${hot.slice(1)} and sends both emails, then crashes **before** it commits. Kafka's bookmark for orders-${hot.slice(1)} still says ${committed[hot]}.`,
      insight: "Work done but not committed is invisible to Kafka. It will be handed out again.",
      code: "crash",
      active: [victim, hot],
      packet: lost[0],
    });

    const survivors = members.filter((c) => c !== victim);
    const alone = survivors.length === 0;
    if (!alone) assign(survivors);
    s.metric("busy consumers", `${Math.min(survivors.length, 3)} of ${n}`, { tone: "warning", bar: Math.min(survivors.length, 3) / 3 });
    s.step({
      title: alone ? "Nobody left to take over" : "Rebalance: partitions move",
      narrative: alone
        ? "Kafka stops hearing heartbeats from email-1. It is the only member of the group, so **no one** reads orders-0, 1 or 2 until it restarts. Lag stays at 6."
        : `Kafka stops hearing heartbeats from ${NAME[victim]} and **rebalances**: it deals the 3 partitions again between the ${survivors.length} consumer${survivors.length > 1 ? "s" : ""} left. orders-${hot.slice(1)} now belongs to **${NAME[owner[hot]!]}**.${n === 4 ? " The idle spare finally gets work." : ""}`,
      insight: alone
        ? "One consumer is a single point of failure. Run at least two so a partition always has somewhere to go."
        : "A rebalance briefly pauses the group. Newer *cooperative* assignors only move the orphaned partitions.",
      code: "rebalance",
      active: alone ? [...PARTS] : [...survivors, hot],
      packet: alone ? undefined : { edge: `${hot}-${owner[hot]}`, label: "new owner", tone: "warning" },
    });

    if (alone) {
      s.patchInfra(victim, { status: "up", load: 0.1 });
      s.metric("busy consumers", "1 of 1", { tone: "accent", bar: 1 / 3 });
    }
    const heir = owner[hot]!;
    // It re-reads from the committed offset; ana#3 and ana#4 are skipped, so no new emails.
    position[hot] = log[hot].length;
    s.mem("sent-emails table", "ana#3 ✓ ana#4 ✓ → skip", "ref");
    s.metric("duplicates skipped", 2, { tone: "success" });
    s.step({
      title: "Resume from the last commit",
      narrative: `${NAME[heir]}${alone ? " restarts and" : ""} starts orders-${hot.slice(1)} from the committed offset **${committed[hot]}**, so it gets **ana#3 and ana#4 again**. It checks a *sent-emails* table, sees both are done, and skips them.`,
      insight: "Kafka delivers **at least once**: after a crash, some messages come twice. Make consumers **idempotent** so a repeat is harmless.",
      code: "idempotent",
      active: [heir, hot],
      packet: { edge: `${hot}-${heir}`, label: "ana#3 again → skip", tone: "warning" },
    });
  }

  if (crash) s.free("email-1").free("email-2");
  const drain = read([...PARTS]);
  const done = commit([...PARTS]);
  showLag();
  s.metric("emails sent", total, { tone: "success" });
  s.mem("committed offsets", PARTS.map((p) => `${p}: ${committed[p]}`).join(" · "), "new");
  const working = new Set(PARTS.map((p) => owner[p])).size;
  s.step({
    title: working > 1 ? "Drained in parallel" : "One consumer drains it all",
    narrative:
      working > 1
        ? `${working} consumers work through their partitions **at the same time** and commit. Lag is back to **0**.`
        : "email-1 works through all three partitions **by itself**, then commits. It gets there, but three consumers would be three times faster.",
    insight: "More partitions and more consumers in the group means more emails per second, with no one sending the same email twice.",
    code: "commit",
    active: [...PARTS, ...new Set(PARTS.map((p) => owner[p]!))],
    packet: drain[0] ?? done[0],
    traffic: [...drain.slice(1), ...(drain.length ? done : done.slice(1))].slice(0, 8),
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("shop", 0, 0, { caption: "producer", title: "order-service", icon: "cart", props: [{ key: "sent", value: "0" }] });
  s.infra("list", 0, 0, { caption: "plain list", title: "orders list", icon: "boxes", props: [{ key: "items", value: "0" }] });
  s.infra("c1", 0, 0, { caption: "worker", title: "worker-1", icon: "server", status: "up", props: [{ key: "position", value: "0" }], load: 0.1 });
  s.edge("shop-list", "shop", "list");
  s.edge("list-c1", "list", "c1");

  s.metric("waiting", "0", { tone: "success", bar: 0 });
  s.step({
    title: "One list, one worker",
    narrative: "The order-service appends every order to **one shared list**. A single worker reads it from the top and sends the emails.",
    insight: "It works fine while orders trickle in.",
    code: "list",
    active: ["shop", "list", "c1"],
  });

  s.prop("shop", "sent", 6, "accent").prop("list", "items", 6, "warning");
  s.metric("waiting", "6", { tone: "warning", bar: 0.6 });
  s.step({
    title: "Lunch rush",
    narrative: "Six orders arrive at once. They all land in the same list, behind each other.",
    insight: "There is only one line, so only one thing can happen at a time.",
    code: "burst",
    active: ["shop", "list"],
    packet: { edge: "shop-list", label: "order#1" },
    traffic: [
      { edge: "shop-list", label: "order#2", delay: 0.2 },
      { edge: "shop-list", label: "order#3", delay: 0.4 },
      { edge: "shop-list", label: "order#4", delay: 0.6 },
    ],
  });

  s.prop("c1", "position", 2, "accent").patchInfra("c1", { status: "busy", load: 0.95 });
  s.metric("waiting", "4", { tone: "danger", bar: 0.4 });
  s.step({
    title: "One worker can't keep up",
    narrative: "worker-1 sends emails one by one. After two, **four customers** are still waiting for their confirmation, and more orders keep coming.",
    insight: "With one reader, the backlog only grows faster than you can drain it.",
    code: "slow",
    active: ["c1"],
    packet: { edge: "list-c1", label: "order#1 +1" },
  });

  s.infra("c2", 0, 0, { caption: "worker", title: "worker-2", icon: "server", status: "up", props: [{ key: "position", value: "0" }], load: 0.1 });
  s.edge("list-c2", "list", "c2", { variant: "chaos" });
  s.step({
    title: "Add a second worker",
    narrative: "To catch up, someone starts **worker-2** on the same list. Nothing tells it what worker-1 already did, so it starts **from the top**.",
    insight: "Two readers with their own private bookmarks don't share the work. They repeat it.",
    code: "second",
    active: ["c2", "list"],
  });

  s.prop("c2", "position", 2, "danger").patchInfra("c2", { tone: "danger" });
  s.metric("duplicate emails", "2", { tone: "danger", bar: 1 });
  s.mem("order#1", "emailed twice", "error").mem("order#2", "emailed twice", "error");
  s.step({
    title: "Everyone gets two emails",
    narrative: "worker-2 sends confirmations for **order#1 and order#2** again. Those customers now have two emails each, and a refund job would refund them twice.",
    insight: "Without partitions owned by one worker each, adding workers adds duplicates, not speed.",
    code: "dup",
    active: ["c1", "c2"],
    packet: { edge: "list-c2", label: "order#1 again", tone: "danger" },
    traffic: [{ edge: "list-c2", label: "order#2 again", tone: "danger", delay: 0.3 }],
  });
  return s.steps;
}

export const kafkaGroups: PatternDefinition = {
  id: "kafkaGroups",
  name: "Kafka Consumer Groups",
  category: "messaging",
  tagline: "Split a stream into partitions, one owner each",
  intent: "Spread a stream of events across several workers so each event is handled once, in order per key, and work moves to another worker when one dies.",
  controls: [
    {
      type: "select",
      key: "consumers",
      label: "Consumers",
      options: [
        { value: "1", label: "1 consumer", icon: "server" },
        { value: "2", label: "2 consumers", icon: "server" },
        { value: "3", label: "3 consumers", icon: "server" },
        { value: "4", label: "4 consumers", icon: "userPlus" },
      ],
    },
    { type: "toggle", key: "crash", label: "A consumer crashes", icon: "power" },
  ],
  defaultConfig: { consumers: "3", crash: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 40], [45, 14], [45, 40], [45, 66], [82, 14], [82, 40], [82, 66]],
    edges: [[0, 1], [0, 2], [0, 3], [1, 4], [2, 5], [3, 6]],
  },
  snippets: () => import("./snippets/kafkaGroups"),
  anti: {
    title: "Two workers, one list",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Many services need to react to the same events (emails, analytics, search) **at their own pace**.",
      "One worker can't keep up and you want to add more **without sending anything twice**.",
      "Events for the same thing (a customer, an order) must be handled **in order**: use it as the key.",
      "You want to replay history: Kafka keeps messages for days, not just until they're read.",
    ],
    avoidWhen: [
      "A handful of jobs per minute: a simple queue (SQS, RabbitMQ) or a database table is far less to run.",
      "You need per-message routing, priorities or delays: classic queues do those; Kafka doesn't.",
      "You need a reply right now (request/response): call the service directly.",
    ],
    related: [
      { id: "observer", note: "Kafka is observer at system scale: producers don't know who is listening." },
      { id: "outbox", note: "Write the event to an outbox table in the same transaction, then publish it to Kafka. No lost events." },
      { id: "retry", note: "A consumer that fails retries the message, which is one more reason handlers must be idempotent." },
      { id: "loadBalancer", note: "A consumer group is a load balancer for events, but sticky: one partition, one owner." },
    ],
  },
  interview: {
    pitch:
      "Producers write events to a Kafka **topic** that is split into **partitions**. The message key picks the partition, so all events for one customer stay **in order**. Consumers that share a **group id** split the partitions between them: each partition has exactly one owner, so the work is shared and never duplicated. They commit offsets as they go, and if one dies Kafka **rebalances** its partitions to the others, which resume from the last commit.",
    followUps: [
      {
        level: "beginner",
        q: "What are a topic, a partition and an offset?",
        a: "A **topic** is a named list of events, like *orders*. It's split into **partitions**, so several consumers can share the work. An **offset** is the position in a partition, like a bookmark: *I've read up to number 42*.",
      },
      {
        level: "experienced",
        q: "Why partitions? How many consumers can I usefully run?",
        a: "Partitions are the unit of parallelism. A group can have at most **one active consumer per partition**, so 3 partitions means at most 3 busy consumers; a 4th sits idle as a spare. Choose the partition count for the peak throughput you expect, since adding partitions later re-maps keys.",
      },
      {
        level: "experienced",
        q: "Does Kafka guarantee ordering?",
        a: "Only **within a partition**. Across partitions there's no global order. That's why you key by the thing that needs order (customer id, order id): all its events go to one partition and one consumer.",
      },
      {
        level: "experienced",
        q: "Kafka vs RabbitMQ or SQS?",
        a: "A classic queue **deletes** a message once one worker acks it, and can route, prioritise and delay single messages. Kafka is a **log**: messages stay for the retention period, many groups read the same topic independently, and you can replay. Pick Kafka for high-volume event streams with several readers; a queue for task distribution.",
      },
      {
        level: "senior",
        q: "At-least-once or exactly-once?",
        a: "Commit after processing gives **at-least-once**: a crash before commit means the message is redelivered. Commit before gives at-most-once (you can lose messages). Kafka's transactions give exactly-once *inside Kafka*, but side effects like emails still need **idempotent consumers**: dedupe by event id.",
      },
    ],
    tradeoffs: [
      "More partitions = more parallelism, but more open files, longer rebalances and leader elections. Thousands per broker is fine; millions isn't.",
      "Committing after every message is safest but slow; committing in batches is fast but means more duplicates after a crash.",
      "Keying by customer keeps order, but one very busy customer makes a **hot partition** that a single consumer must handle alone.",
    ],
    numbers: [
      "One partition: roughly 10 MB/s, or tens of thousands of small messages per second",
      "Default retention: 7 days (configurable, can be forever with compaction)",
      "A consumer is declared dead after missing heartbeats for ~45 s (session.timeout.ms); a rebalance takes seconds",
      "End-to-end latency on a healthy cluster: a few milliseconds",
    ],
  },
  refactor: [
    {
      title: "Split the list into a partitioned topic",
      narrative: "Replace the shared list with a Kafka topic `orders` that has **3 partitions**. The order-service writes to the topic.",
      insight: "Three separate logs can be read by three workers at once, without stepping on each other.",
      code: "topic",
      cut: ["list"],
      add: ["orders", "p0", "p1", "p2"],
      wire: ["shop-p0", "shop-p1", "shop-p2"],
    },
    {
      title: "Key every message by customer",
      narrative: "Each order carries the customer id as its key, so `hash(key) % 3` decides the partition.",
      insight: "Same customer, same partition: their emails go out in the order they ordered.",
      code: "key",
    },
    {
      title: "Put the workers in one consumer group",
      narrative: "The workers become **email-service** consumers with one group id. Kafka gives each of them its own partition, and a third consumer joins.",
      insight: "One owner per partition: the work is shared, never repeated.",
      code: "assign",
      add: ["email-service", "c1", "c2", "c3"],
      wire: ["p0-c1", "p1-c2", "p2-c3"],
    },
    {
      title: "Commit offsets as you go",
      narrative: "After sending emails, each consumer commits its offset. A replacement consumer starts from there after a crash.",
      insight: "The committed offset is the shared bookmark the two plain workers never had.",
      code: "commit",
    },
  ],
};
