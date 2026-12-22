import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const MODES = ["queue", "pubsub"] as const;
type Mode = (typeof MODES)[number];

const CONSUMERS = ["c1", "c2", "c3"] as const;
type Cid = (typeof CONSUMERS)[number];
const WORKER: Record<Cid, string> = { c1: "worker-1", c2: "worker-2", c3: "worker-3" };
const SUB: Record<Cid, string> = { c1: "email", c2: "inventory", c3: "analytics" };
const SUB_ICON = { c1: "mail", c2: "box", c3: "chart" } as const;

function stage(s: Scene, mode: Mode) {
  const pub = mode === "pubsub";
  s.infra("users", 0, 0, { caption: "customer", title: "Shopper", icon: "users", props: [{ key: "orders", value: "0" }] });
  s.infra("shop", 0, 0, {
    caption: "producer",
    title: "order-service",
    icon: "cart",
    props: [{ key: pub ? "published" : "jobs pushed", value: "0" }],
  });
  s.infra("broker", 0, 0, {
    caption: pub ? "topic" : "work queue",
    title: pub ? "order-placed" : "email-jobs",
    icon: pub ? "radio" : "layers",
    props: [{ key: pub ? "subscribers" : "waiting", value: "0" }],
  });
  for (const c of CONSUMERS) {
    s.infra(c, 0, 0, {
      caption: pub ? "subscriber" : "worker",
      title: pub ? SUB[c] : WORKER[c],
      icon: pub ? SUB_ICON[c] : "server",
      status: "up",
      props: [{ key: pub ? "got" : "jobs done", value: "0" }],
      load: 0.08,
    });
    s.edge(`broker-${c}`, "broker", c);
  }
  s.edge("users-shop", "users", "shop", { label: "POST /checkout" });
  s.edge("shop-broker", "shop", "broker", { label: pub ? "PUBLISH" : "LPUSH" });
}

function buildPubSub(s: Scene, offline: boolean) {
  s.mem("topic", "order-placed", "ref");
  s.metric("checkout time", "—").metric("copies delivered", "0");
  s.step({
    title: "One event, many listeners",
    narrative: "When a shopper places an order, three services care: **email** sends a receipt, **inventory** lowers the stock, **analytics** counts the sale. They all listen to one topic, `order-placed`.",
    insight: "The order service only knows the topic name, not who is listening.",
    code: "topic",
    active: ["broker", ...CONSUMERS],
  });

  s.prop("broker", "subscribers", "3", "accent");
  s.mem("subscriptions", "email · inventory · analytics", "new");
  s.step({
    title: "Each service subscribes",
    narrative: "Each service tells the broker *\"send me every order-placed event\"*. The broker gives each one its **own mailbox**.",
    insight: "Adding a fourth service later is one more subscription. The order service doesn't change.",
    code: "subscribe",
    active: ["broker", ...CONSUMERS],
    packet: { edge: "broker-c1", label: "SUBSCRIBE", reverse: true },
    traffic: [
      { edge: "broker-c2", label: "SUBSCRIBE", reverse: true, delay: 0.15 },
      { edge: "broker-c3", label: "SUBSCRIBE", reverse: true, delay: 0.3 },
    ],
  });

  if (offline) {
    s.patchInfra("c3", { status: "down", load: 0 });
    s.mem("analytics", "offline (redeploying)", "error");
    s.step({
      title: "Analytics goes offline",
      narrative: "The analytics service is restarting for a deploy. Its subscription is **durable**, so the broker keeps its mailbox open while it's gone.",
      insight: "Durable means the broker remembers the subscriber even when nobody is connected.",
      code: "durable",
      active: ["c3", "broker"],
    });
  }

  s.prop("users", "orders", "1", "accent").prop("shop", "published", "1", "accent");
  s.step({
    title: "A shopper checks out",
    narrative: "The order service saves **order#42** and publishes **one** event: *order#42 was placed*.",
    insight: "One publish, however many services are listening.",
    code: "publish",
    active: ["users", "shop", "broker"],
    packet: { edge: "users-shop", label: "order#42" },
    traffic: [{ edge: "shop-broker", label: "order-placed #42", delay: 0.6 }],
  });

  s.metric("checkout time", "40 ms", { tone: "success", bar: 0.05 });
  s.step({
    title: "The shopper hears back at once",
    narrative: "The order service replies **200 OK** right away. It doesn't wait for the receipt email or the analytics update.",
    insight: "Slow side jobs no longer make checkout slow.",
    code: "ack",
    active: ["users", "shop"],
    packet: { edge: "users-shop", label: "200 OK", tone: "success", reverse: true },
  });

  const live = offline ? (["c1", "c2"] as const) : CONSUMERS;
  for (const c of live) s.prop(c, "got", "order#42", "accent");
  if (offline) s.prop("broker", "waiting for analytics", "1", "warning");
  s.metric("copies delivered", `${live.length} of 3`, { tone: offline ? "warning" : "success", bar: live.length / 3 });
  s.step({
    title: "Everyone gets their own copy",
    narrative: offline
      ? "The broker copies the event into every mailbox. Email and inventory get theirs now; **analytics' copy waits** in its mailbox."
      : "The broker copies the event into every mailbox: email, inventory and analytics **each get their own copy**.",
    insight: "This is fan-out: the same news, delivered to everyone who asked for it.",
    code: "fanout",
    active: ["broker", ...live],
    packet: { edge: "broker-c1", label: "#42" },
    traffic: live.slice(1).map((c, i) => ({ edge: `broker-${c}`, label: "#42", delay: (i + 1) * 0.15 })),
  });

  s.prop("c1", "receipt", "sent", "success").prop("c2", "stock", "9 → 8", "success");
  s.patchInfra("c1", { load: 0.3 }).patchInfra("c2", { load: 0.3 });
  if (!offline) s.prop("c3", "sales today", "1", "success").patchInfra("c3", { load: 0.3 });
  s.step({
    title: "Each does its own job",
    narrative: "Email sends the receipt, inventory lowers stock from 9 to 8" + (offline ? "." : ", analytics adds one sale.") + " They work **in parallel** and don't know about each other.",
    insight: "A slow or broken subscriber only delays its own work, never checkout or the others.",
    code: "handle",
    active: [...live],
  });

  if (offline) {
    s.patchInfra("c3", { status: "up", load: 0.3 });
    s.prop("c3", "got", "order#42", "accent").prop("c3", "sales today", "1", "success");
    s.prop("broker", "waiting for analytics", "0", "success");
    s.metric("copies delivered", "3 of 3", { tone: "success", bar: 1 });
    s.mem("analytics", "back, caught up", "new");
    s.step({
      title: "Analytics comes back and catches up",
      narrative: "Analytics restarts and reads its mailbox: **order#42 was waiting**. It counts the sale. Nothing was lost.",
      insight: "Plain Redis PUBLISH would have dropped it. Durable subscriptions (Redis Streams, Kafka, SNS + SQS) keep it.",
      code: "durable",
      active: ["broker", "c3"],
      packet: { edge: "broker-c3", label: "#42 (waited)", tone: "warning" },
    });
  }
}

function buildQueue(s: Scene, offline: boolean) {
  s.mem("queue", "email-jobs", "ref");
  s.metric("checkout time", "—").metric("jobs waiting", "0", { tone: "success", bar: 0 });
  s.step({
    title: "One queue, three identical workers",
    narrative: "Sending a receipt email is slow, so the order service hands it off. Jobs go into one queue, **email-jobs**, and three identical email workers take from it.",
    insight: "A work queue spreads a pile of jobs across many workers.",
    code: "queue",
    active: ["broker", ...CONSUMERS],
  });

  s.step({
    title: "Workers wait for a job",
    narrative: "Each worker asks the queue *\"give me the next job\"* and waits. The queue hands each job to **just one** of them.",
    insight: "Workers pull work when they're free, so a busy worker never gets swamped.",
    code: "consume",
    active: ["broker", ...CONSUMERS],
    packet: { edge: "broker-c1", label: "BRPOP", reverse: true },
    traffic: [
      { edge: "broker-c2", label: "BRPOP", reverse: true, delay: 0.15 },
      { edge: "broker-c3", label: "BRPOP", reverse: true, delay: 0.3 },
    ],
  });

  if (offline) {
    s.patchInfra("c3", { status: "down", load: 0 });
    s.mem("worker-3", "offline (redeploying)", "error");
    s.step({
      title: "worker-3 goes offline",
      narrative: "worker-3 restarts for a deploy. Nobody has to tell the order service: it never knew worker-3 existed.",
      insight: "Producers only know the queue, so workers can come and go freely.",
      code: "durable",
      active: ["c3"],
    });
  }

  s.prop("users", "orders", "3", "accent").prop("shop", "jobs pushed", "3", "accent").prop("broker", "waiting", "3", "warning");
  s.metric("jobs waiting", "3", { tone: "warning", bar: 0.3 });
  s.step({
    title: "Three orders, three jobs",
    narrative: "Three shoppers check out. For each order the order service pushes one **send-receipt** job onto the queue.",
    insight: "Pushing a job takes about a millisecond, much faster than sending an email.",
    code: "push",
    active: ["users", "shop", "broker"],
    packet: { edge: "users-shop", label: "order#1" },
    traffic: [
      { edge: "users-shop", label: "order#2", delay: 0.15 },
      { edge: "users-shop", label: "order#3", delay: 0.3 },
      { edge: "shop-broker", label: "job #1", delay: 0.5 },
      { edge: "shop-broker", label: "job #2", delay: 0.65 },
      { edge: "shop-broker", label: "job #3", delay: 0.8 },
    ],
  });

  s.metric("checkout time", "40 ms", { tone: "success", bar: 0.05 });
  s.step({
    title: "Shoppers hear back at once",
    narrative: "Each shopper gets **200 OK** as soon as the job is queued, not after the email is sent.",
    insight: "Slow side jobs no longer make checkout slow.",
    code: "ack",
    active: ["users", "shop"],
    packet: { edge: "users-shop", label: "200 OK", tone: "success", reverse: true },
  });

  const done: Record<Cid, number> = { c1: 0, c2: 0, c3: 0 };
  const give = (pairs: Array<[Cid, number]>) =>
    pairs.map(([c, n], i) => {
      done[c]++;
      s.prop(c, "jobs done", done[c], "accent").patchInfra(c, { load: Math.min(0.9, 0.1 + done[c] * 0.18) });
      return { edge: `broker-${c}`, label: `job #${n}`, delay: i * 0.2 };
    });
  const first = give(offline ? [["c1", 1], ["c2", 2], ["c1", 3]] : [["c1", 1], ["c2", 2], ["c3", 3]]);
  s.prop("broker", "waiting", "0", "success");
  s.metric("jobs waiting", "0", { tone: "success", bar: 0 });
  s.step({
    title: "Each job goes to exactly one worker",
    narrative: offline
      ? "job #1 goes to worker-1, job #2 to worker-2, and job #3 to whoever is free next: **worker-1** again. Each receipt is sent **once**."
      : "job #1 goes to worker-1, job #2 to worker-2, job #3 to worker-3. Each receipt is sent **once**, by one worker.",
    insight: "This is point-to-point: one message, one receiver.",
    code: "deliver",
    active: ["broker", ...(offline ? (["c1", "c2"] as const) : CONSUMERS)],
    packet: first[0],
    traffic: first.slice(1),
  });

  s.prop("users", "orders", "9", "accent").prop("shop", "jobs pushed", "9", "accent");
  const rush = give(
    offline
      ? [["c1", 4], ["c2", 5], ["c1", 6], ["c2", 7], ["c1", 8], ["c2", 9]]
      : [["c1", 4], ["c2", 5], ["c3", 6], ["c1", 7], ["c2", 8], ["c3", 9]],
  );
  s.metric("jobs done", "9", { tone: "success" });
  s.step({
    title: "Lunch rush: the workers share it",
    narrative: offline
      ? "Six more jobs arrive. worker-1 and worker-2 split them, so they're busier, but **no job is lost or sent twice**."
      : "Six more jobs arrive and the three workers split them evenly. Need more speed? **Start more workers.**",
    insight: "A queue lets you scale by adding identical workers, with no change to the producer.",
    code: "deliver",
    active: ["broker", ...CONSUMERS],
    packet: rush[0],
    traffic: rush.slice(1),
  });

  if (offline) {
    s.patchInfra("c3", { status: "up", load: 0.1 });
    s.mem("worker-3", "back, asking for jobs", "new");
    s.step({
      title: "worker-3 comes back",
      narrative: "worker-3 restarts and simply asks for the next job. Nothing was lost while it was away: the jobs **waited in the queue**.",
      insight: "The queue keeps jobs until a worker takes them, so a dead worker only means less speed.",
      code: "durable",
      active: ["broker", "c3"],
      packet: { edge: "broker-c3", label: "BRPOP", reverse: true },
    });
  }
}

function build(config: PatternConfig): SimStep[] {
  const mode = readString(config, "mode", MODES, "pubsub");
  const offline = readBool(config, "offline");
  const s = new Scene();
  stage(s, mode);
  if (mode === "pubsub") buildPubSub(s, offline);
  else buildQueue(s, offline);
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("users", 0, 0, { caption: "customer", title: "Shopper", icon: "users", props: [{ key: "waiting", value: "—" }] });
  s.infra("shop", 0, 0, { caption: "checkout", title: "order-service", icon: "cart", props: [{ key: "calls", value: "3, one by one" }] });
  for (const c of CONSUMERS) {
    s.infra(c, 0, 0, { caption: "service", title: SUB[c], icon: SUB_ICON[c], status: "up", props: [{ key: "replies in", value: c === "c1" ? "50 ms" : c === "c2" ? "80 ms" : "70 ms" }], load: 0.1 });
    s.edge(`shop-${c}`, "shop", c, { variant: "chaos" });
  }
  s.edge("users-shop", "users", "shop", { label: "POST /checkout" });

  s.metric("checkout time", "—").metric("failed checkouts", "0", { tone: "success" });
  s.step({
    title: "Order service calls everyone",
    narrative: "After saving the order, the order service **calls** email, inventory and analytics itself, one after another.",
    insight: "Checkout now depends on three other services being up and fast.",
    code: "direct",
    active: ["shop", ...CONSUMERS],
  });

  s.prop("users", "waiting", "200 ms", "warning");
  s.metric("checkout time", "200 ms", { tone: "warning", bar: 0.2 });
  s.step({
    title: "Checkout waits for all three",
    narrative: "The shopper waits 50 + 80 + 70 = **200 ms**: the sum of every call, even though they don't care about analytics.",
    insight: "Synchronous calls add up. Each new service makes checkout slower.",
    code: "wait",
    active: ["users", "shop", ...CONSUMERS],
    packet: { edge: "shop-c1", label: "send receipt" },
    traffic: [
      { edge: "shop-c2", label: "lower stock", delay: 0.3 },
      { edge: "shop-c3", label: "count sale", delay: 0.6 },
    ],
  });

  s.patchInfra("c3", { status: "busy", load: 0.95 }).prop("c3", "replies in", "3 s", "danger");
  s.prop("users", "waiting", "3.1 s", "danger");
  s.metric("checkout time", "3.1 s", { tone: "danger", bar: 1 });
  s.step({
    title: "Analytics gets slow",
    narrative: "Analytics is having a bad day and takes **3 seconds** to answer. Every checkout now takes over 3 seconds.",
    insight: "The slowest service you call sets your speed.",
    code: "slow",
    active: ["shop", "c3"],
    packet: { edge: "shop-c3", label: "…still waiting", tone: "warning" },
  });

  s.patchInfra("c3", { status: "down", load: 0 });
  s.prop("users", "waiting", "error", "danger");
  s.metric("failed checkouts", "100%", { tone: "danger", bar: 1 });
  s.step({
    title: "Analytics is down: checkout fails",
    narrative: "Then analytics crashes. The call fails, so **checkout fails**, and the shop loses real orders because of a reporting tool.",
    insight: "Tight coupling turns a small outage into a big one.",
    code: "down",
    active: ["users", "shop", "c3"],
    packet: { edge: "users-shop", label: "500 error", tone: "danger", reverse: true },
  });

  s.step({
    title: "A new service means editing checkout",
    narrative: "Marketing wants a **loyalty-points** service too. Someone has to edit the order code, add a fourth call and redeploy checkout.",
    insight: "The producer knows every consumer, so every new consumer is a change to the producer.",
    code: "change",
    active: ["shop"],
  });
  return s.steps;
}

export const pubSub: PatternDefinition = {
  id: "pubSub",
  name: "Queue vs Pub/Sub",
  category: "messaging",
  tagline: "Share the work, or share the news",
  intent: "Hand work to other services through a broker: a work queue gives each job to one worker, pub/sub gives every subscriber its own copy of an event.",
  controls: [
    {
      type: "select",
      key: "mode",
      label: "Delivery",
      options: [
        { value: "queue", label: "Work queue", icon: "layers" },
        { value: "pubsub", label: "Pub/sub", icon: "radio" },
      ],
    },
    { type: "toggle", key: "offline", label: "A subscriber is offline", icon: "unplug" },
  ],
  defaultConfig: { mode: "pubsub", offline: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 40], [32, 40], [56, 40], [86, 14], [86, 40], [86, 66]],
    edges: [[0, 1], [1, 2], [2, 3], [2, 4], [2, 5]],
  },
  snippets: () => import("./snippets/pubSub"),
  anti: {
    title: "Order service calls everyone directly",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "**Work queue**: a pile of slow jobs (emails, image resizing, reports) that any one of several identical workers can do.",
      "**Pub/sub**: several services need to hear the same news (*order placed*, *user signed up*) and react in their own way.",
      "The caller shouldn't wait: reply to the user now, do the rest in the background.",
      "You want to add new consumers later **without changing the producer**.",
    ],
    avoidWhen: [
      "The caller needs the answer right now (check stock *before* accepting the order): make a direct call.",
      "A tiny app with one consumer: a function call or a database table is simpler than running a broker.",
      "You can't tolerate a message arriving twice and can't make the handler idempotent: brokers deliver **at least once**.",
    ],
    related: [
      { id: "kafkaGroups", note: "Kafka does both: each consumer group gets every event (pub/sub), and inside a group partitions are split (work queue)." },
      { id: "observer", note: "Pub/sub is Observer across the network, with a broker in the middle so nobody has to be online at the same time." },
      { id: "outbox", note: "Save the order and the event in one transaction, then publish, so an event is never lost between the two." },
      { id: "idempotency", note: "Messages can arrive twice, so consumers should skip ones they've already handled." },
    ],
  },
  interview: {
    pitch:
      "Instead of the order service calling every other service, it puts a message on a broker and replies to the user straight away. With a **work queue**, each message goes to exactly one of several identical workers, which spreads load. With **pub/sub**, each subscribing service gets its own copy, which spreads news. Either way the producer doesn't know or wait for its consumers, so a slow or broken consumer can't break checkout.",
    followUps: [
      {
        level: "beginner",
        q: "What is the difference between a queue and pub/sub?",
        a: "With a **queue**, each message is done by **one** worker, like tickets in a kitchen. With **pub/sub**, **every** subscriber gets its own copy, like a school announcement.",
      },
      {
        level: "experienced",
        q: "What happens if a consumer is down?",
        a: "With a durable queue or subscription the messages wait and it catches up when it's back. Plain Redis PUBLISH is fire-and-forget: offline subscribers miss them. Use Redis Streams, Kafka, RabbitMQ or SNS + SQS when messages must not be lost.",
      },
      {
        level: "experienced",
        q: "How do you avoid processing a message twice?",
        a: "You usually can't: brokers deliver **at least once** (a worker can crash after doing the job but before acking). Make handlers idempotent: store the message id and skip ones you've seen.",
      },
      {
        level: "experienced",
        q: "Does order matter?",
        a: "A single queue is roughly first in, first out, but several workers finish in any order. If one customer's events must stay in order, partition by customer id (Kafka) or use FIFO queues with a group id.",
      },
      {
        level: "experienced",
        q: "What if a message keeps failing?",
        a: "Retry a few times with backoff, then move it to a **dead-letter queue** so it doesn't block everything. Alert on the DLQ and replay after fixing the bug.",
      },
      {
        level: "senior",
        q: "The queue keeps growing and never gets empty. What do you do?",
        a: "Work arrives faster than it's done. First look at the **age of the oldest message**, since that's the delay users feel. Then find out why: one slow call, failing messages that keep coming back, or simply more traffic. Add workers only if the database behind them can take it. If not, slow the producers down (**backpressure**), or drop work that's too old to matter.",
      },
    ],
    tradeoffs: [
      "Faster, more resilient producer vs **eventual consistency**: the email arrives a second later, not inside the request.",
      "Fewer direct dependencies vs one more piece of infrastructure (the broker) to run and monitor.",
      "Harder to debug: a request becomes a chain of messages, so you need correlation ids and tracing.",
    ],
    numbers: [
      "Pushing a message to Redis / SQS: ~1–10 ms",
      "Redis lists: 100k+ operations / s on one node",
      "SQS keeps messages up to 14 days; Kafka keeps them as long as you configure",
    ],
  },
  refactor: [
    {
      title: "Put a broker in the middle",
      narrative: "Remove the three direct calls. The order service now publishes one event to a topic and moves on.",
      insight: "The order service stops knowing who cares about orders.",
      code: "topic",
      cut: ["shop-c1", "shop-c2", "shop-c3"],
      add: ["broker"],
      wire: ["shop-broker"],
    },
    {
      title: "Services subscribe",
      narrative: "Email, inventory and analytics each subscribe to `order-placed` and get their own copy.",
      insight: "New services join by subscribing, with no change to checkout.",
      code: "subscribe",
      add: ["c1", "c2", "c3"],
      wire: ["broker-c1", "broker-c2", "broker-c3"],
    },
    {
      title: "Reply first, work later",
      narrative: "Checkout publishes and replies 200 OK at once. Receipts and stock updates happen a moment later.",
      insight: "Checkout time is now one publish, not the sum of three calls.",
      code: "publish",
    },
    {
      title: "Make subscriptions durable",
      narrative: "If a subscriber is down, its messages wait in its mailbox until it comes back.",
      insight: "A broken analytics service now delays analytics, not sales.",
      code: "durable",
    },
  ],
};
