import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const MODES = ["cp", "ap"] as const;
type Mode = (typeof MODES)[number];

function setup(s: Scene, caption: string) {
  s.infra("buyerA", 0, 0, { caption: "buyer in Mumbai", title: "Riya", icon: "phone", props: [{ key: "ticket", value: "—" }] });
  s.infra("buyerB", 0, 0, { caption: "buyer in Delhi", title: "Kabir", icon: "phone", props: [{ key: "ticket", value: "—" }] });
  for (const [id, title] of [["dcA", "Data centre A"], ["dcB", "Data centre B"]] as const) {
    s.infra(id, 0, 0, {
      caption,
      title,
      icon: "database",
      status: "up",
      props: [
        { key: "seat 41", value: "free" },
        { key: "seat 42", value: "free" },
      ],
      load: 0.2,
    });
  }
  s.edge("buyerA-dcA", "buyerA", "dcA");
  s.edge("buyerB-dcB", "buyerB", "dcB");
  s.edge("dcA-dcB", "dcA", "dcB", { label: "replication link" });
}

function build(config: PatternConfig): SimStep[] {
  const mode: Mode = readString(config, "mode", MODES, "cp");
  const heal = readBool(config, "heal");
  const s = new Scene();
  setup(s, mode === "cp" ? "ticket db · CP" : "ticket db · AP");

  s.mem("seat 42", "free (the last seat)", "value");
  s.metric("link", "up", { tone: "success", bar: 1 }).metric("double-sold", "0", { tone: "success" });
  s.step({
    title: "The last seat, kept in two places",
    narrative: "A concert ticket site keeps its seats in **two data centres**, so a fire in one doesn't take the site down. Seat 42 is the **last** free seat.",
    insight: "Two copies give you safety and nearby servers, but now they have to agree.",
    code: "setup",
    active: ["dcA", "dcB"],
  });

  s.prop("dcA", "seat 41", "sold", "accent").prop("dcB", "seat 41", "sold", "success");
  s.step({
    title: "Normally, every sale is copied",
    narrative: "Someone buys seat 41 in Mumbai. Data centre A tells B over the link, and both copies say **sold**.",
    insight: "While the link works, both sides always agree.",
    code: "sync",
    active: ["dcA", "dcB"],
    packet: { edge: "dcA-dcB", label: "seat 41 sold", tone: "success" },
  });

  s.edge("dcA-dcB", "dcA", "dcB", { label: "partition ✗", variant: "chaos" });
  s.metric("link", "down", { tone: "danger", bar: 0 });
  s.mem("partition", "A and B can't talk", "error");
  s.step({
    title: "The link breaks",
    narrative: "A cable is cut between the two data centres. Both are **still running** and still reachable by their users, but they can't reach **each other**. That's a **partition**.",
    insight: "In a distributed system this *will* happen. You only get to choose how you behave when it does.",
    code: "partition",
    active: ["dcA", "dcB"],
    packet: { edge: "dcA-dcB", label: "ping ✗", tone: "danger" },
  });

  s.step({
    title: "Two buyers click Buy on seat 42",
    narrative: "At the same moment, **Riya** in Mumbai and **Kabir** in Delhi both try to buy seat 42. Each request reaches its nearest data centre.",
    insight: "Neither side can ask the other: has the seat already gone?",
    code: "buy",
    active: ["buyerA", "buyerB"],
    packet: { edge: "buyerA-dcA", label: "buy 42" },
    traffic: [{ edge: "buyerB-dcB", label: "buy 42", delay: 0.1 }],
  });

  if (mode === "cp") {
    s.prop("dcA", "seat 42", "sold to Riya", "accent").prop("buyerA", "ticket", "seat 42 ✓", "success");
    s.prop("buyerB", "ticket", "error, try later", "danger");
    s.patchInfra("dcB", { status: "busy" });
    s.prop("dcB", "seat 42", "locked (can't check)", "warning");
    s.metric("Kabir's side", "refusing", { tone: "warning", bar: 0.5 });
    s.step({
      title: "CP: the side that can't check says no",
      narrative: "Seat 42 is owned by data centre A, so A can sell it to Riya. B **can't reach A** to check, so it refuses: *\"Something went wrong, try again.\"*",
      insight: "Choosing **consistency** means giving an error rather than an answer that might be wrong.",
      code: "cp",
      active: ["dcA", "dcB", "buyerB"],
      packet: { edge: "buyerA-dcA", label: "seat 42 ✓", tone: "success", reverse: true },
      traffic: [{ edge: "buyerB-dcB", label: "503 try later", tone: "danger", reverse: true, delay: 0.2 }],
    });
    s.mem("seat 42", "sold once, to Riya", "new");
    s.step({
      title: "Never double-sold, but some users see errors",
      narrative: "Exactly **one** ticket exists for seat 42. The price: while the link is down, Delhi users can't buy anything that A owns.",
      insight: "Pick CP for money, stock and seats: anything where being wrong is worse than being unavailable.",
      code: "cp",
      active: ["buyerA", "buyerB"],
    });
  } else {
    s.prop("dcA", "seat 42", "sold to Riya", "accent").prop("dcB", "seat 42", "sold to Kabir", "accent");
    s.prop("buyerA", "ticket", "seat 42 ✓", "success").prop("buyerB", "ticket", "seat 42 ✓", "success");
    s.metric("double-sold", "1", { tone: "danger", bar: 1 });
    s.step({
      title: "AP: both sides say yes",
      narrative: "Each data centre sees seat 42 as free in **its own copy**, so each one sells it. Riya and Kabir both get a confirmation.",
      insight: "Choosing **availability** means every request gets an answer, even if the two sides now disagree.",
      code: "ap",
      active: ["dcA", "dcB"],
      packet: { edge: "buyerA-dcA", label: "seat 42 ✓", tone: "success", reverse: true },
      traffic: [{ edge: "buyerB-dcB", label: "seat 42 ✓", tone: "success", reverse: true, delay: 0.1 }],
    });
    s.mem("seat 42", "A: Riya · B: Kabir (conflict)", "error");
    s.step({
      title: "Two tickets for one seat",
      narrative: "No errors, nobody waited, but the system now holds **two different truths** about seat 42. Someone will have to sort it out later.",
      insight: "AP is great when a conflict is cheap to fix (likes, carts, view counts), bad when it's a real seat.",
      code: "ap",
      active: ["dcA", "dcB", "buyerA", "buyerB"],
    });
  }

  if (heal) {
    s.edge("dcA-dcB", "dcA", "dcB", { label: "replication link" });
    s.metric("link", "up", { tone: "success", bar: 1 });
    s.free("partition");
    if (mode === "cp") {
      s.prop("dcB", "seat 42", "sold to Riya", "success").patchInfra("dcB", { status: "up" });
      s.prop("buyerB", "ticket", "sold out", "neutral");
      s.metric("Kabir's side", "answering", { tone: "success", bar: 1 });
      s.step({
        title: "The link comes back: B catches up",
        narrative: "The cable is fixed. B receives the sale it missed, starts answering again, and tells Kabir the seat is **sold out**. Nothing to clean up.",
        insight: "CP pays during the partition (errors) and nothing after it.",
        code: "heal",
        active: ["dcA", "dcB"],
        packet: { edge: "dcA-dcB", label: "seat 42 → Riya", tone: "success" },
      });
    } else {
      s.step({
        title: "The link comes back: the copies compare notes",
        narrative: "The cable is fixed. A and B swap what they did during the partition and spot that **both** sold seat 42.",
        insight: "AP pays after the partition: someone has to reconcile.",
        code: "heal",
        active: ["dcA", "dcB"],
        packet: { edge: "dcA-dcB", label: "42 → Riya @10:00:01", tone: "warning" },
        traffic: [{ edge: "dcA-dcB", label: "42 → Kabir @10:00:02", tone: "warning", reverse: true, delay: 0.3 }],
      });
      s.prop("dcB", "seat 42", "sold to Riya", "success");
      s.prop("buyerB", "ticket", "refund + sorry voucher", "warning");
      s.metric("double-sold", "0 (1 refunded)", { tone: "warning", bar: 0 });
      s.mem("seat 42", "Riya (first sale wins)", "new");
      s.step({
        title: "Fix the conflict: first sale wins, refund the other",
        narrative: "A rule decides the winner: the **earliest** sale keeps the seat. Kabir gets a refund and an apology. A shopping cart would simply **merge** both versions.",
        insight: "Every AP system needs a merge rule: last-write-wins, first-write-wins, merge, or ask a human.",
        code: "merge",
        active: ["dcA", "dcB", "buyerB"],
        packet: { edge: "buyerB-dcB", label: "refund", tone: "warning", reverse: true },
      });
    }
  }

  s.mem("PACELC", "no partition: latency vs consistency", "value");
  s.step({
    title: "No partition? Then it's speed vs freshness",
    narrative: "CAP only matters **during** a partition. The rest of the time the choice is **PACELC**: if Partitioned, pick A or C; **Else**, pick low **L**atency (answer now) or **C**onsistency (wait for the other copy).",
    insight: "Most of the time you're trading milliseconds for freshness, not uptime for correctness.",
    code: "pacelc",
    active: ["dcA", "dcB"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  setup(s, "ticket db");
  s.mem("design", "assume the link is always up", "value");
  s.step({
    title: "Two copies, and we assume the link always works",
    narrative: "Same two data centres. Each one sells from its own copy and **fires off** a message to the other, never checking that it arrived.",
    insight: "Nobody decided what should happen when the two can't talk.",
    code: "assume",
    active: ["dcA", "dcB"],
  });

  s.edge("dcA-dcB", "dcA", "dcB", { label: "silently broken", variant: "chaos" });
  s.step({
    title: "The link quietly breaks",
    narrative: "The cable is cut. Messages between A and B are **lost**, but the code ignores send errors, so nothing alerts anyone.",
    insight: "A partition you don't detect is worse than one you do.",
    code: "copy",
    active: ["dcA", "dcB"],
    packet: { edge: "dcA-dcB", label: "sale msg ✗", tone: "danger" },
  });

  s.prop("dcA", "seat 42", "sold to Riya", "accent").prop("dcB", "seat 42", "sold to Kabir", "accent");
  s.prop("buyerA", "ticket", "seat 42 ✓", "success").prop("buyerB", "ticket", "seat 42 ✓", "success");
  s.step({
    title: "Both sides sell seat 42",
    narrative: "Riya buys from A and Kabir buys from B. Each side sees the seat as free and sells it.",
    insight: "Without a plan, you got AP by accident, minus the part that fixes conflicts.",
    code: "sell",
    active: ["buyerA", "buyerB", "dcA", "dcB"],
    packet: { edge: "buyerA-dcA", label: "seat 42 ✓", tone: "success", reverse: true },
    traffic: [{ edge: "buyerB-dcB", label: "seat 42 ✓", tone: "success", reverse: true, delay: 0.1 }],
  });

  s.edge("dcA-dcB", "dcA", "dcB", { label: "replication link" });
  s.mem("seat 42", "A: Riya · B: Kabir (nobody checks)", "error");
  s.step({
    title: "The link comes back. Nobody notices",
    narrative: "Later messages flow again, but the lost ones are never re-sent. The two copies **disagree forever** and no job compares them.",
    insight: "There's no reconcile step because the design never imagined a partition.",
    code: "copy",
    active: ["dcA", "dcB"],
    packet: { edge: "dcA-dcB", label: "later sales", tone: "neutral" },
  });

  s.prop("buyerA", "ticket", "at seat 42", "danger").prop("buyerB", "ticket", "also at seat 42", "danger");
  s.metric("angry customers", "2", { tone: "danger", bar: 1 });
  s.step({
    title: "Concert night: two people, one seat",
    narrative: "Riya and Kabir both turn up holding valid tickets for seat 42. That's the first time anyone finds out.",
    insight: "Every replicated system must decide its partition behaviour up front: refuse (CP) or accept and reconcile (AP).",
    code: "double",
    active: ["buyerA", "buyerB"],
  });
  return s.steps;
}

export const capTheorem: PatternDefinition = {
  id: "capTheorem",
  name: "CAP Theorem",
  category: "databases",
  tagline: "When copies can't talk: refuse, or answer and fix it later",
  intent: "When a network partition splits your replicas, choose consistency (refuse some requests) or availability (answer and reconcile later).",
  controls: [
    {
      type: "select",
      key: "mode",
      label: "During a partition",
      options: [
        { value: "cp", label: "Choose consistency (CP)", icon: "lock" },
        { value: "ap", label: "Choose availability (AP)", icon: "zap" },
      ],
    },
    { type: "toggle", key: "heal", label: "The link comes back", icon: "plug" },
  ],
  defaultConfig: { mode: "cp", heal: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 25], [10, 75], [55, 25], [55, 75]],
    edges: [[0, 2], [1, 3], [2, 3]],
  },
  snippets: () => import("./snippets/capTheorem"),
  anti: {
    title: "Pretend the network never breaks",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "You keep copies of data in more than one place (replicas, regions) and need to say what happens when they can't talk.",
      "Choose **CP** for money, stock, seats and anything that must never be double-spent.",
      "Choose **AP** for likes, carts, feeds and counters, where a later merge is cheap.",
    ],
    avoidWhen: [
      "One database on one machine: there is no partition to choose about.",
      "Don't say \"we pick CA\": a distributed system can't opt out of partitions, only out of handling them.",
      "Don't pick one letter for the whole system: each feature (payments vs likes) can choose differently.",
    ],
    related: [
      { id: "dbReplication", note: "Async replicas are AP-ish and can serve stale reads; reading from the leader is the CP choice." },
      { id: "sharding", note: "Each shard is usually replicated too, so each shard makes its own CAP choice." },
      { id: "saga", note: "Sagas accept temporary inconsistency across services and fix it with compensating steps, an AP mindset." },
      { id: "idempotency", note: "Retries during a partition must be safe to repeat, or reconciling gets even harder." },
    ],
  },
  interview: {
    pitch:
      "CAP says that when a **network partition** splits my replicas, I must choose: stay **consistent** by refusing requests on the side that can't confirm, or stay **available** by answering everywhere and reconciling conflicts later. Partitions are unavoidable, so the real choice is CP vs AP, per feature. When there's no partition, **PACELC** adds the everyday trade-off: latency vs consistency.",
    followUps: [
      {
        level: "beginner",
        q: "What is a network partition?",
        a: "The machines are fine, but they **can't reach each other**, for example because a cable between two data centres is cut. Each side keeps running and doesn't know what the other side is doing.",
      },
      {
        level: "experienced",
        q: "Give examples of CP and AP systems.",
        a: "CP: ZooKeeper, etcd, HBase, a single-leader SQL database (the cut-off side can't write). AP: Cassandra, DynamoDB (default settings), DNS. Many databases let you tune it per query (Cassandra `QUORUM` vs `ONE`).",
      },
      {
        level: "experienced",
        q: "Why can't you have CA?",
        a: "Because you can't stop the network from failing. Saying \"CA\" really means \"single machine\" or \"we haven't thought about partitions\".",
      },
      {
        level: "experienced",
        q: "What does 'consistency' mean here?",
        a: "**Linearizability**: every read sees the latest write, as if there were one copy. Not the C in ACID, which is about rules and constraints.",
      },
      {
        level: "senior",
        q: "How does an AP system fix conflicts?",
        a: "Last-write-wins by timestamp (simple, can lose data), version vectors to detect conflicts, **CRDTs** that merge automatically (counters, sets, carts), or business rules (refund, apology).",
      },
    ],
    tradeoffs: [
      "CP: never wrong, but some users see errors during a partition.",
      "AP: always answers, but you need a merge rule and must live with temporary disagreement.",
      "PACELC: even with a healthy network, waiting for replicas adds latency; not waiting risks stale reads.",
    ],
    numbers: [
      "Quorum with N = 3 replicas: write to W = 2, read from R = 2 (R + W > N means reads see the latest write)",
      "Cross-region round trip: ~50–150 ms, the price of a consistent write",
      "Same-region round trip: ~1 ms",
    ],
  },
  refactor: [
    {
      title: "Detect the partition",
      narrative: "Check that replication messages arrive. When the other side stops answering, say so instead of ignoring it.",
      insight: "You can only choose a behaviour for a failure you can see.",
      code: "partition",
    },
    {
      title: "For seats, refuse when you can't check (CP)",
      narrative: "A sale needs the seat's owner to agree. The side that can't reach it returns an error instead of guessing.",
      insight: "A short error is far cheaper than two people at one seat.",
      code: "cp",
    },
    {
      title: "For cheap data, accept and reconcile (AP)",
      narrative: "For things like carts and likes, keep answering and merge the two copies when the link returns.",
      insight: "Choose per feature: the same system can be CP for payments and AP for likes.",
      code: "merge",
    },
  ],
};
