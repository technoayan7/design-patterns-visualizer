import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function workers(s: Scene) {
  for (const [id, title] of [["a", "Server A"], ["b", "Server B"]] as const) {
    s.infra(id, 0, 0, { caption: "app server", title, icon: "server", status: "up", props: [{ key: "doing", value: "nothing yet" }], load: 0.1 });
  }
}

function build(config: PatternConfig): SimStep[] {
  const crash = readBool(config, "crash");
  const pause = readBool(config, "pause");
  const s = new Scene();
  workers(s);
  s.infra("lock", 0, 0, { caption: "redis · the lock", title: "monthly-bills", icon: "lock", status: "up", props: [{ key: "held by", value: "nobody" }] });
  s.infra("bills", 0, 0, {
    caption: "database",
    title: "Bills",
    icon: "database",
    status: "up",
    props: [
      { key: "sent", value: "no" },
      { key: "last ticket", value: "32" },
    ],
  });
  s.edge("a-lock", "a", "lock", { label: "try to lock" });
  s.edge("b-lock", "b", "lock", { label: "try to lock" });
  s.edge("a-bills", "a", "bills", { label: "write" });
  s.edge("b-bills", "b", "bills", { label: "write" });

  s.metric("bills per customer", "0").metric("lock time left", "—");
  s.prop("a", "doing", "wants to send bills").prop("b", "doing", "wants to send bills");
  s.step({
    title: "Two servers, one job",
    narrative: "At 02:00 the monthly bills go out. The same app runs on **two servers**, and both have the same timer. Only one may do the job.",
    insight: "A normal lock in code (a mutex) lives inside **one** program. Server B can't see it.",
    code: "job",
    active: ["a", "b"],
  });

  s.prop("lock", "held by", "A · ticket 33", "success");
  s.prop("a", "doing", "has the lock", "success");
  s.metric("lock time left", "30 s", { tone: "success", bar: 1 });
  s.mem("lock", "A, ticket 33, 30 seconds", "new");
  s.step({
    title: "A asks first and gets the lock",
    narrative: "A tells Redis: *write my name here, but only if it's **empty**, and delete it after 30 seconds*. It also gets a **ticket number**: 33.",
    insight: "Checking and writing are one single step in Redis, so two servers can never both see *empty*.",
    code: "acquire",
    active: ["a", "lock"],
    packet: { edge: "a-lock", label: "SET NX PX 30000" },
    traffic: [{ edge: "a-lock", label: "OK, ticket 33", tone: "success", reverse: true, delay: 0.6 }],
  });

  s.prop("b", "doing", "waits", "warning");
  s.step({
    title: "B is told no",
    narrative: "B asks a moment later. The name is already there, so Redis says **no**. B can skip the job, or wait a little and try again.",
    insight: "When B tries again, it waits a slightly random time. Otherwise many servers would all ask at the same moment.",
    code: "busy",
    active: ["b", "lock"],
    packet: { edge: "b-lock", label: "SET NX PX 30000" },
    traffic: [{ edge: "b-lock", label: "no", tone: "danger", reverse: true, delay: 0.6 }],
  });

  if (crash) {
    s.patchInfra("a", { status: "down" });
    s.prop("a", "doing", "crashed", "danger");
    s.metric("lock time left", "12 s", { tone: "warning", bar: 0.4 });
    s.step({
      title: "A crashes while it holds the lock",
      narrative: "A dies before it sends anything, and it can't give the lock back. But the lock has an **end time**.",
      insight: "Never make a lock without an end time. One crash would block the job forever.",
      code: "expire",
      active: ["a", "lock"],
    });
    s.prop("lock", "held by", "B · ticket 34", "success");
    s.prop("b", "doing", "has the lock", "success");
    s.metric("lock time left", "30 s", { tone: "success", bar: 1 });
    s.mem("lock", "B, ticket 34, 30 seconds", "new");
    s.step({
      title: "The time runs out, and B takes over",
      narrative: "After 30 seconds Redis deletes the lock by itself. B tries again and gets it, with **ticket 34**.",
      insight: "The end time is a trade: too short, and a slow server loses its lock. Too long, and everyone waits after a crash.",
      code: "takeover",
      active: ["b", "lock"],
      packet: { edge: "b-lock", label: "SET NX PX 30000" },
      traffic: [{ edge: "b-lock", label: "OK, ticket 34", tone: "success", reverse: true, delay: 0.6 }],
    });
  } else if (pause) {
    s.patchInfra("a", { status: "busy" });
    s.prop("a", "doing", "frozen for 40 s", "danger");
    s.metric("lock time left", "0 s", { tone: "danger", bar: 0 });
    s.step({
      title: "A freezes for 40 seconds",
      narrative: "A isn't dead, only stuck: a long memory clean-up, or a slow disk. Meanwhile its lock **runs out**, and A doesn't know.",
      insight: "This is the hard part of distributed locks. A server can believe it has the lock when it doesn't.",
      code: "expire",
      active: ["a", "lock"],
    });
    s.prop("lock", "held by", "B · ticket 34", "success");
    s.prop("b", "doing", "has the lock", "success");
    s.metric("lock time left", "30 s", { tone: "success", bar: 1 });
    s.mem("lock", "B, ticket 34, 30 seconds", "new");
    s.step({
      title: "B takes the lock, with ticket 34",
      narrative: "The lock is free, so B gets it. Now **two servers** think it's their job: B is right, and A is wrong.",
      insight: "Each new lock gets a higher ticket number. This is called a **fencing token**.",
      code: "takeover",
      active: ["b", "lock"],
      packet: { edge: "b-lock", label: "SET NX PX 30000" },
      traffic: [{ edge: "b-lock", label: "OK, ticket 34", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  const takeover = crash || pause;
  const who = takeover ? "b" : "a";
  const name = takeover ? "B" : "A";
  const ticket = takeover ? 34 : 33;
  s.prop(who, "doing", "sending bills", "accent");
  s.prop("bills", "sent", `yes, by ${name}`, "success").prop("bills", "last ticket", String(ticket), "accent");
  s.metric("bills per customer", "1", { tone: "success" });
  s.step({
    title: `${name} does the job`,
    narrative: `${name} sends the bills and saves the result. It shows its ticket: **${ticket}**. The database remembers the highest ticket it has seen.`,
    insight: "If the work takes longer than planned, the holder asks for more time every few seconds. Some libraries do this for you.",
    code: "work",
    active: [who, "bills"],
    packet: { edge: `${who}-bills`, label: `bills, ticket ${ticket}`, tone: "success" },
  });

  if (pause && !crash) {
    s.patchInfra("a", { status: "up" });
    s.prop("a", "doing", "refused", "danger");
    s.mem("A's write", "ticket 33 is older than 34", "error");
    s.step({
      title: "A wakes up, and is refused",
      narrative: "A carries on as if nothing happened and sends ticket **33**. The database has already seen **34**, so it says no.",
      insight: "The lock stops most double work. The ticket stops the last bit, because the **database itself** checks.",
      code: "fence",
      active: ["a", "bills"],
      packet: { edge: "a-bills", label: "bills, ticket 33", tone: "danger" },
      traffic: [{ edge: "a-bills", label: "too old ✗", tone: "danger", reverse: true, delay: 0.6 }],
    });
  }

  s.prop("lock", "held by", "nobody");
  s.prop(who, "doing", "done", "success");
  s.metric("lock time left", "—");
  s.mem("lock", "free", "null");
  s.step({
    title: "Give the lock back, if it's still yours",
    narrative: `${name} deletes the lock, but only after checking that its **own name** is still on it. Redis does both in one small script.`,
    insight: "Without that check, a slow server could delete a lock that already belongs to somebody else.",
    code: "release",
    active: [who, "lock"],
    packet: { edge: `${who}-lock`, label: "delete if mine", tone: "success" },
  });

  s.mem("also", "make the job safe to repeat", "ref");
  s.step({
    title: "One bill for each customer",
    narrative: "Every customer got exactly **one** bill. To be extra safe, the bills table also has a unique rule: *one bill per customer per month*.",
    insight: "Use a lock to avoid **wasted** work. If a double would really hurt, let the database refuse it too.",
    code: "unique",
    active: ["bills"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  workers(s);
  s.infra("bills", 0, 0, { caption: "database", title: "Bills", icon: "database", status: "up", props: [{ key: "sent", value: "no" }] });
  s.edge("a-bills-x", "a", "bills", { variant: "chaos" });
  s.edge("b-bills-x", "b", "bills", { variant: "chaos" });
  s.metric("bills per customer", "0");
  s.step({
    title: "One server became two",
    narrative: "The bill job was written when there was one server. Now there are two, and **both timers** ring at 02:00.",
    insight: "Nobody changed the job. Adding a server for more traffic is what broke it.",
    code: "timer",
    active: ["a", "b"],
  });
  s.prop("a", "doing", "sees: not sent").prop("b", "doing", "sees: not sent");
  s.step({
    title: "Both look, both see \"not sent\"",
    narrative: "Each server asks the database: *were the bills sent?* Both ask at the same moment, and both hear **no**.",
    insight: "Looking first and acting later leaves a gap. This is a race condition.",
    code: "check",
    active: ["a", "b", "bills"],
    packet: { edge: "a-bills-x", label: "sent? no", reverse: true },
    traffic: [{ edge: "b-bills-x", label: "sent? no", reverse: true, delay: 0.1 }],
  });
  s.prop("bills", "sent", "twice!", "danger");
  s.metric("bills per customer", "2", { tone: "danger", bar: 1 });
  s.mem("customers", "billed twice", "error");
  s.step({
    title: "Every customer gets two bills",
    narrative: "Both servers send all the bills. In the morning the support team has **thousands of angry emails**.",
    insight: "A mutex in the code doesn't help here. Each server would lock its own mutex and carry on.",
    code: "twice",
    active: ["a", "b", "bills"],
    packet: { edge: "a-bills-x", label: "bills", tone: "danger" },
    traffic: [{ edge: "b-bills-x", label: "bills again", tone: "danger", delay: 0.15 }],
  });
  s.patchInfra("a", { status: "down" });
  s.prop("a", "doing", "crashed").prop("b", "doing", "waits forever", "danger");
  s.prop("bills", "locked", "yes, since Monday", "danger");
  s.mem("lock row", "never removed", "error");
  s.step({
    title: "Quick fix: a \"locked\" flag",
    narrative: "Next month they add a `locked = yes` flag. Server A sets it and then **crashes**. The flag stays, and nobody sends bills until someone notices.",
    insight: "A lock without an end time turns one crash into a job that never runs again.",
    code: "stuck",
    active: ["b", "bills"],
    packet: { edge: "b-bills-x", label: "locked", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const distributedLock: PatternDefinition = {
  id: "distributedLock",
  name: "Distributed Locks",
  category: "reliability",
  tagline: "Two servers, one job: only one may do it",
  intent: "Let only one of many servers do a job at a time, with a lock that they all can see, that ends by itself after a crash, and that hands out ticket numbers.",
  controls: [
    { type: "toggle", key: "crash", label: "The holder crashes", icon: "power" },
    { type: "toggle", key: "pause", label: "The holder freezes", icon: "timer" },
  ],
  defaultConfig: { crash: false, pause: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[14, 25], [14, 75], [60, 25], [60, 75]],
    edges: [[0, 2], [1, 2], [0, 3], [1, 3]],
  },
  snippets: () => import("./snippets/distributedLock"),
  anti: { title: "Every server runs the job", build: buildAnti },
  guide: {
    useWhen: [
      "A timed job runs on several servers, but only one should do the work.",
      "Two users must not change the same thing at once, like holding the same cinema seat for five minutes.",
      "Doing the work twice wastes time or money, and it's hard to make it safe to repeat.",
    ],
    avoidWhen: [
      "All the data is in one SQL database. `SELECT … FOR UPDATE` or a unique rule is simpler and safer.",
      "The job can be made safe to repeat. Then you may not need a lock at all.",
      "Many requests per second need the same lock. They'd all stand in one line. Use a queue, or split the work.",
    ],
    related: [
      { id: "idempotency", note: "Makes a repeat harmless. It's often better than a lock, and good to have next to one." },
      { id: "kafkaGroups", note: "Each partition goes to one consumer, so work is split up without any lock." },
      { id: "capTheorem", note: "When the network splits, a lock service must choose: be unavailable, or risk two holders." },
      { id: "retry", note: "Servers that didn't get the lock try again with growing, slightly random waits." },
    ],
  },
  interview: {
    pitch:
      "When several servers must not do the same job at once, I use a **lock they all can see**. In Redis it's one command: `SET lock my-id NX PX 30000`. It writes only if nobody holds it, and it **ends by itself**, so a crash can't block the job forever. I delete it only if it's still mine. A frozen server may think it still has the lock, so the database also checks a rising **ticket number** and refuses old ones.",
    followUps: [
      {
        level: "beginner",
        q: "Why isn't a normal mutex enough?",
        a: "A mutex lives in the memory of **one program**. Another server has its own memory and its own mutex. The lock must be in a place that all servers can reach, like Redis or the database.",
      },
      {
        level: "beginner",
        q: "What if the server that holds the lock crashes?",
        a: "The lock has an **end time**. After 30 seconds, for example, it disappears by itself and another server can take it.",
      },
      {
        level: "experienced",
        q: "Why must you check the owner before deleting?",
        a: "Say A is slow and its lock runs out. B takes the lock. Now A finishes and deletes the lock, but it's **B's**. So write a random id into the lock, and delete it only if the id is still yours. Do both in one Lua script, so nothing can happen in between.",
      },
      {
        level: "experienced",
        q: "How long should the lock last?",
        a: "Longer than the job normally takes, but short enough that you can wait for it after a crash. For long jobs, use a short time and **renew** it every few seconds while you work.",
      },
      {
        level: "experienced",
        q: "Could you do this with PostgreSQL only?",
        a: "Yes, and often you should. `pg_try_advisory_lock` gives you a lock that is freed when the connection closes. `SELECT … FOR UPDATE SKIP LOCKED` lets many workers each take a different row. It's one less system to run.",
      },
      {
        level: "senior",
        q: "A holder can freeze and wake up after its lock ended. How do you stay correct?",
        a: "No lock with an end time can prevent that alone. Use a **fencing token**: every lock comes with a rising number, and the **storage** refuses any number lower than the highest it has seen. If the storage can't check that, treat the lock as a way to save work, not as a guarantee.",
      },
      {
        level: "senior",
        q: "Redis or ZooKeeper / etcd?",
        a: "Redis copies data to its replica **a moment later**. If it fails over at a bad time, two servers can get the same lock. ZooKeeper and etcd agree among several machines first, so they are safer and slower, and they give you rising numbers to use as tickets. Redis is fine to avoid double work. Use the others when a double is a disaster.",
      },
      {
        level: "senior",
        q: "What do you think about Redlock?",
        a: "Redlock takes the lock on most of five separate Redis servers. It handles one server failing. But it still depends on clocks and pauses, and it gives you **no fencing token**. If I need real safety I'd use etcd with fencing. If I don't, one Redis is enough.",
      },
    ],
    tradeoffs: [
      "A short end time recovers fast after a crash, but a slow holder may lose its lock.",
      "Redis locks are fast and simple; etcd or ZooKeeper locks are safer but slower.",
      "A lock makes everyone wait in line. Work that is safe to repeat needs no line.",
    ],
    numbers: [
      "Common setup: 30 s end time, renewed every 10 s while the job runs",
      "Getting a Redis lock: under 1 ms inside one data centre. etcd: a few ms",
    ],
  },
  refactor: [
    {
      title: "Put a lock where both can see it",
      narrative: "Add Redis with one key, `monthly-bills`. A server writes its name there, but only if the key is empty. It ends after 30 seconds.",
      insight: "One place decides, in one step. There's no gap between looking and acting.",
      code: "acquire",
      add: ["lock"],
      wire: ["a-lock", "b-lock"],
    },
    {
      title: "Only the holder does the work",
      narrative: "Both servers still wake up at 02:00. The one without the lock stops right there.",
      insight: "You can add a third or a tenth server, and nothing changes.",
      code: "work",
      cut: ["a-bills-x", "b-bills-x"],
      add: ["a", "b"],
      wire: ["a-bills", "b-bills"],
    },
    {
      title: "The database checks the ticket",
      narrative: "Each lock comes with a higher number. The database remembers the last one and refuses anything older.",
      insight: "Now even a server that was frozen can't do damage when it wakes up.",
      code: "fence",
      add: ["bills"],
    },
  ],
};
