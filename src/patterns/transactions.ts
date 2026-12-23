import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function bank(s: Scene) {
  s.infra("a", 0, 0, { caption: "app server", title: "Server A", icon: "server", status: "up", props: [{ key: "job", value: "Maya sends Leo ₹500" }] });
  s.infra("b", 0, 0, { caption: "app server", title: "Server B", icon: "server", status: "up", props: [{ key: "job", value: "nothing yet" }] });
}

function rows(s: Scene) {
  s.infra("maya", 0, 0, { caption: "row in accounts", title: "Maya", icon: "wallet", props: [{ key: "balance", value: "₹2,000" }] });
  s.infra("leo", 0, 0, { caption: "row in accounts", title: "Leo", icon: "wallet", props: [{ key: "balance", value: "₹100" }] });
}

function build(config: PatternConfig): SimStep[] {
  const crash = readBool(config, "crash");
  const deadlock = readBool(config, "deadlock");
  const s = new Scene();
  bank(s);
  s.infra("db", 0, 0, { caption: "database", title: "Bank database", icon: "database", status: "up", props: [{ key: "open work", value: "none" }] });
  rows(s);
  s.edge("a-db", "a", "db", { label: "SQL" }).edge("b-db", "b", "db", { label: "SQL" });
  s.edge("db-maya", "db", "maya").edge("db-leo", "db", "leo");
  s.metric("money in the bank", "₹2,100", { tone: "success" });
  s.step({
    title: "One transfer, two changes",
    narrative: "Maya sends Leo **₹500**. That's two changes: take it from Maya, and give it to Leo. If only one of them happens, money is lost.",
    insight: "A **transaction** ties several changes together: all of them happen, or none.",
    code: "begin",
    active: ["a", "db"],
    packet: { edge: "a-db", label: "BEGIN" },
  });

  s.prop("db", "open work", "A: Maya -500", "accent");
  s.prop("maya", "locked by", "A", "warning");
  s.mem("A's draft", "Maya ₹1,500", "new");
  s.step({
    title: "Take the money from Maya",
    narrative: "Maya's new balance is ₹1,500, but it's only a **draft**. Everyone else still sees ₹2,000. Her row is locked for A.",
    insight: "Nobody can see half-done work. This is the **I** in ACID: isolation.",
    code: "debit",
    active: ["a", "db", "maya"],
    packet: { edge: "a-db", label: "Maya -500" },
    traffic: [{ edge: "db-maya", label: "lock", tone: "warning", delay: 0.5 }],
  });

  if (crash) {
    s.patchInfra("a", { status: "down" });
    s.prop("db", "open work", "none");
    s.prop("maya", "locked by", "nobody");
    s.mem("A's draft", "thrown away", "null");
    s.step({
      title: "Server A crashes in the middle",
      narrative: "The connection is gone before the second change. The database throws the draft away. This is called a **rollback**. Maya still has ₹2,000.",
      insight: "This is the **A** in ACID: atomic. You don't need any code to clean up.",
      code: "rollback",
      active: ["a", "db", "maya"],
      packet: { edge: "db-maya", label: "undo", tone: "danger" },
    });
    s.patchInfra("a", { status: "up" });
    s.prop("db", "open work", "A: Maya -500", "accent");
    s.prop("maya", "locked by", "A", "warning");
    s.mem("A's draft", "Maya ₹1,500", "new");
    s.step({
      title: "It starts again from the beginning",
      narrative: "Server A is back and runs the **whole** transfer again: `BEGIN`, then take ₹500 from Maya.",
      insight: "Trying again is safe, because the first try left nothing behind.",
      code: "debit",
      active: ["a", "db", "maya"],
      packet: { edge: "a-db", label: "Maya -500" },
    });
  }

  s.prop("b", "job", "Maya pays ₹1,800", "warning").prop("b", "state", "waits", "warning");
  s.mem("B", "waits for Maya's row", "ref");
  s.step({
    title: "Someone else wants the same row",
    narrative: "At the same moment, Maya pays **₹1,800** in a shop. Server B wants to change her row, but A has it. So B **waits**.",
    insight: "Without this, both would start from ₹2,000, and one change would be lost.",
    code: "lock",
    active: ["b", "db", "maya"],
    packet: { edge: "b-db", label: "Maya -1800", tone: "warning" },
  });

  s.prop("db", "open work", "A: Maya -500, Leo +500", "accent");
  s.prop("leo", "locked by", "A", "warning");
  s.mem("A's draft", "Maya ₹1,500, Leo ₹600", "new");
  s.step({
    title: "Give the money to Leo",
    narrative: "Now the second change: Leo's draft says **₹600**. Both changes are ready, but still nobody else can see them.",
    insight: "Keep this part short. While A holds the rows, others wait. Never call another company in the middle.",
    code: "credit",
    active: ["a", "db", "leo"],
    packet: { edge: "a-db", label: "Leo +500" },
    traffic: [{ edge: "db-leo", label: "lock", tone: "warning", delay: 0.5 }],
  });

  s.infra("log", 0, 0, { caption: "on disk", title: "Change log", icon: "disk", status: "up", props: [{ key: "last line", value: "Maya -500, Leo +500 ✓", tone: "success" }] });
  s.edge("db-log", "db", "log", { label: "writes first" });
  s.prop("db", "open work", "none");
  s.prop("maya", "balance", "₹1,500", "success").prop("maya", "locked by", "nobody");
  s.prop("leo", "balance", "₹600", "success").prop("leo", "locked by", "nobody");
  s.mem("A's draft", "saved", "new");
  s.step({
    title: "COMMIT: both at once",
    narrative: "`COMMIT` first writes one line to a **log on disk**. Then both balances change together. The bank still has ₹2,100.",
    insight: "If the power fails now, the database reads the log and carries on. This is the **D** in ACID: durable.",
    code: "commit",
    active: ["a", "db", "log", "maya", "leo"],
    packet: { edge: "a-db", label: "COMMIT", tone: "success" },
    traffic: [{ edge: "db-log", label: "write", tone: "success", delay: 0.5 }],
  });

  s.prop("b", "state", "refused", "danger");
  s.mem("B", "₹1,500 is not enough", "error");
  s.step({
    title: "Now it's B's turn",
    narrative: "B gets the row and sees the **new** balance, ₹1,500. That's less than ₹1,800. The rule *never below zero* says no, and B rolls back.",
    insight: "Rules live in the database, so no app can forget them. This is the **C** in ACID: consistent.",
    code: "check",
    active: ["b", "db", "maya"],
    packet: { edge: "b-db", label: "not enough", tone: "danger", reverse: true },
  });

  if (deadlock) {
    s.prop("a", "job", "Maya → Leo").prop("a", "state", "has Maya, wants Leo", "danger");
    s.prop("b", "job", "Leo → Maya").prop("b", "state", "has Leo, wants Maya", "danger");
    s.prop("maya", "locked by", "A", "warning").prop("leo", "locked by", "B", "warning");
    s.mem("deadlock", "A waits for B, B for A", "error");
    s.step({
      title: "Both wait for each other",
      narrative: "A has Maya's row and wants Leo's. B has Leo's and wants Maya's. They would wait **forever**. That's a deadlock. The database notices, and stops one of them.",
      insight: "Two habits help: always take rows in the **same order**, and try again if the database stops you.",
      code: "deadlock",
      active: ["a", "b", "maya", "leo", "db"],
      packet: { edge: "a-db", label: "wants Leo", tone: "danger" },
      traffic: [{ edge: "b-db", label: "wants Maya", tone: "danger", delay: 0.1 }],
    });
    s.prop("maya", "locked by", "nobody").prop("leo", "locked by", "nobody");
    s.prop("a", "state", "done", "success").prop("b", "state", "tries again", "warning");
    s.free("deadlock");
  }

  s.mem("read committed", "never see drafts", "ref").mem("repeatable read", "+ what I read doesn't change", "ref").mem("serializable", "+ as if one after the other", "ref");
  s.step({
    title: "You choose how strict it is",
    narrative: "Stricter means fewer surprises, but more waiting. **Read committed** is the normal choice. **Serializable** acts as if everything ran one after the other.",
    insight: "Start with the default. Go stricter only where two people changing things at once would really hurt.",
    code: "level",
    active: ["db"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  bank(s);
  rows(s);
  s.edge("a-maya-x", "a", "maya", { variant: "chaos" }).edge("a-leo-x", "a", "leo", { variant: "chaos" }).edge("b-maya-x", "b", "maya", { variant: "chaos" });
  s.metric("money in the bank", "₹2,100");
  s.step({
    title: "Two updates, one after the other",
    narrative: "The code sends two separate updates: first Maya, then Leo. Each one is saved **at once**. On a good day, it works.",
    insight: "There is a tiny gap between the two. With a million transfers a day, somebody lands in it.",
    code: "two",
    active: ["a", "maya", "leo"],
    packet: { edge: "a-maya-x", label: "Maya -500" },
    traffic: [{ edge: "a-leo-x", label: "Leo +500", delay: 0.8 }],
  });
  s.patchInfra("a", { status: "down" });
  s.prop("maya", "balance", "₹1,500", "danger").prop("leo", "balance", "₹100", "danger");
  s.metric("money in the bank", "₹1,600", { tone: "danger" });
  s.mem("₹500", "gone", "error");
  s.step({
    title: "A crash in the gap",
    narrative: "Server A dies after the first update. Maya has paid, and Leo got nothing. **₹500 is gone**, and no error was saved anywhere.",
    insight: "\"Give it back in the catch block\" doesn't help: a dead server doesn't run a catch block.",
    code: "crash",
    active: ["a", "maya", "leo"],
    packet: { edge: "a-maya-x", label: "Maya -500", tone: "danger" },
  });
  s.patchInfra("a", { status: "up" });
  s.prop("a", "read", "₹1,500", "danger").prop("b", "read", "₹1,500", "danger").prop("a", "job", "Maya pays ₹200").prop("b", "job", "Maya pays ₹300");
  s.step({
    title: "Two servers read the same number",
    narrative: "Now A takes ₹200 and B takes ₹300. Both read **₹1,500** first, and each does the maths by itself.",
    insight: "Read, calculate, write: that's three steps, and anyone can get in between.",
    code: "read",
    active: ["a", "b", "maya"],
    packet: { edge: "a-maya-x", label: "₹1,500", reverse: true },
    traffic: [{ edge: "b-maya-x", label: "₹1,500", reverse: true, delay: 0.1 }],
  });
  s.prop("maya", "balance", "₹1,200, not ₹1,000", "danger");
  s.mem("A's change", "overwritten", "error");
  s.step({
    title: "The last one wins",
    narrative: "A writes 1,300. Then B writes 1,200. A's change is **lost**: Maya bought two things and paid for one.",
    insight: "This is a *lost update*. It never shows up when you test alone.",
    code: "lost",
    active: ["a", "b", "maya"],
    packet: { edge: "a-maya-x", label: "1,300", tone: "danger" },
    traffic: [{ edge: "b-maya-x", label: "1,200", tone: "danger", delay: 0.4 }],
  });
  return s.steps;
}

export const transactions: PatternDefinition = {
  ...lessonInfo("transactions"),
  intent: "Tie several changes together, so that all of them happen or none does, and keep people who work at the same time out of each other's way.",
  controls: [
    { type: "toggle", key: "crash", label: "Crash in the middle", icon: "power" },
    { type: "toggle", key: "deadlock", label: "Two transfers collide", icon: "lock" },
  ],
  defaultConfig: { crash: false, deadlock: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/transactions"),
  anti: { title: "Two separate updates", build: buildAnti },
  guide: {
    useWhen: [
      "Two or more changes only make sense together: money, orders and stock, a user and their settings.",
      "Several people may change the same row at the same time.",
      "You must be able to say afterwards: this happened, or it didn't.",
    ],
    avoidWhen: [
      "You only change **one** row with one statement. The database already does that fully or not at all.",
      "The changes are in different databases or companies. Use a saga or an outbox instead.",
      "You'd keep it open while a person thinks or another service answers. Everyone else would wait.",
    ],
    related: [
      { id: "sqlVsNoSql", note: "Transactions over many rows are a main reason to pick a SQL database." },
      { id: "saga", note: "For changes in several services: small steps, each with an undo." },
      { id: "outbox", note: "Uses one transaction to save the data and the message to send together." },
      { id: "distributedLock", note: "A lock outside the database, for jobs that are not just changes to rows." },
    ],
  },
  interview: {
    pitch:
      "A transaction groups changes so that **all happen or none does**. In a transfer, taking from Maya and giving to Leo are one unit: if the server dies in between, the database throws the draft away. Rows I change are locked until I finish, so a second payment waits and then sees the new balance. `COMMIT` writes to a log on disk first, so nothing is lost in a power cut. I keep transactions **short**, and take rows in the same order.",
    followUps: [
      {
        level: "beginner",
        q: "What does ACID stand for?",
        a: "**A**tomic: all or nothing. **C**onsistent: the rules you set, such as *never below zero*, always hold. **I**solated: people working at the same time don't see each other's half-done work. **D**urable: once saved, it survives a crash.",
      },
      {
        level: "beginner",
        q: "What is a rollback?",
        a: "Throwing away all changes since `BEGIN`. You can ask for it, and it also happens by itself when the connection is lost.",
      },
      {
        level: "beginner",
        q: "Do I need a transaction for a single `UPDATE`?",
        a: "No. One statement is already all or nothing. `SET balance = balance - 500` is safe, because the database reads and writes in one go. It becomes risky when **your code** reads first and writes later.",
      },
      {
        level: "experienced",
        q: "What are isolation levels?",
        a: "They say what you may see while others work. **Read committed**: only finished work, but a second read may give a new value. **Repeatable read**: what you read stays the same. **Serializable**: the result is as if everyone took turns. Stricter means more waiting or more retries.",
      },
      {
        level: "experienced",
        q: "How do you prevent a lost update?",
        a: "Three ways. Let the database do the maths: `balance = balance - 500`. Lock the row when you read it: `SELECT … FOR UPDATE`. Or add a **version** number and write only if it hasn't changed; if it has, read again. The last one is best when clashes are rare.",
      },
      {
        level: "experienced",
        q: "What do you do about deadlocks?",
        a: "The database finds them and stops one side, so the code must be ready to **try again**. To make them rare, take the rows always in the same order, for example the smaller account id first, and keep transactions short.",
      },
      {
        level: "senior",
        q: "How can people read while someone else is writing?",
        a: "Most databases keep **several versions** of a row. This is called MVCC. A reader sees the version from when it started, and the writer makes a new one. So readers don't block writers. The price: old versions must be cleaned up, and one very long transaction stops that clean-up.",
      },
      {
        level: "senior",
        q: "The money goes to another bank. Can it still be one transaction?",
        a: "No, you can't share a transaction with their database. I'd take the money from Maya and save *transfer 91: sent* in one local transaction. Then a worker tells the other bank, with an idempotency key, and tries again until it answers. If they refuse, a new transaction gives the money back.",
      },
      {
        level: "senior",
        q: "One row is changed by everybody, like the seats of a big concert. What now?",
        a: "Everyone waits in line for that row, so the lock is the limit. **Split** it: 100 rows with 10 seats each, and pick one at random. Or let a single worker take the requests from a queue and answer many of them in one transaction.",
      },
    ],
    tradeoffs: [
      "Locks are easy to reason about, but people wait. Versions let them work at the same time, but some must try again.",
      "Stricter levels remove whole kinds of bugs, but cost speed. Most systems stay with the default and lock a few important rows.",
      "One database with transactions is much simpler than several services with sagas. Don't split too early.",
    ],
    numbers: [
      "Writing the log to disk takes about 1 ms on an SSD. That's most of the cost of a small commit",
      "A lock held for 10 ms lets at most 100 transactions a second change the same row",
      "PostgreSQL looks for deadlocks after 1 second of waiting",
    ],
  },
  refactor: [
    {
      title: "Go through one transaction",
      narrative: "Server A stops sending loose updates. It opens a transaction, and the database does both changes as one.",
      insight: "A crash in the middle now leaves nothing behind.",
      code: "begin",
      cut: ["a-maya-x", "a-leo-x"],
      add: ["db", "maya", "leo", "a"],
      wire: ["a-db", "db-maya", "db-leo"],
    },
    {
      title: "Let the others wait",
      narrative: "Server B uses transactions too. If A has the row, B waits and then sees the new balance.",
      insight: "Nobody works with an old number any more.",
      code: "lock",
      cut: ["b-maya-x"],
      add: ["b"],
      wire: ["b-db"],
    },
    {
      title: "Write it down first",
      narrative: "Each commit goes to a log on disk before the balances change.",
      insight: "After a power cut, the database reads the log and is right again.",
      code: "commit",
      add: ["log"],
      wire: ["db-log"],
    },
  ],
};
