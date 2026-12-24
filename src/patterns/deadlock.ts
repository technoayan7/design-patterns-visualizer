import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

type Person = "ana" | "ben";
type KeyId = "door" | "safe";
const NAME = { ana: "Ana", ben: "Ben" } as const;

/** Two people, two keys, and who has or wants which one. */
class Office {
  readonly s = new Scene();
  private holder: Record<KeyId, Person | null> = { door: null, safe: null };
  private jobs = 0;
  private readonly suffix: string;

  constructor(messy: boolean) {
    this.suffix = messy ? "-x" : "";
    this.s.infra("ana", 0, 0, { caption: "thread", title: "Ana", icon: "user", props: [{ key: "job", value: "put money in" }, { key: "has", value: "no keys" }] });
    this.s.infra("ben", 0, 0, { caption: "thread", title: "Ben", icon: "user", props: [{ key: "job", value: "take money out" }, { key: "has", value: "no keys" }] });
    this.s.infra("door", 0, 0, { caption: "lock 1", title: "Door key", icon: "door", props: [{ key: "with", value: "nobody" }] });
    this.s.infra("safe", 0, 0, { caption: "lock 2", title: "Safe key", icon: "key", props: [{ key: "with", value: "nobody" }] });
    for (const who of ["ana", "ben"] as const) {
      for (const key of ["door", "safe"] as const) this.s.edge(`${who}-${key}${this.suffix}`, who, key, messy ? { variant: "chaos" } : {});
    }
    this.show();
  }

  line(who: Person, key: KeyId) {
    return `${who}-${key}${this.suffix}`;
  }

  private show() {
    for (const who of ["ana", "ben"] as const) {
      const keys = (["door", "safe"] as const).filter((k) => this.holder[k] === who);
      this.s.prop(who, "has", keys.length === 2 ? "both keys" : keys.length ? `${keys[0]} key` : "no keys", keys.length === 2 ? "success" : keys.length ? "accent" : undefined);
    }
    for (const key of ["door", "safe"] as const) this.s.prop(key, "with", this.holder[key] ? NAME[this.holder[key]!] : "nobody", this.holder[key] ? "accent" : undefined);
    this.s.metric("jobs done", `${this.jobs} of 2`, { tone: this.jobs === 2 ? "success" : "neutral", bar: this.jobs / 2 });
  }

  take(who: Person, ...keys: KeyId[]) {
    for (const key of keys) this.holder[key] = who;
    this.show();
  }

  giveBack(who: Person) {
    for (const key of ["door", "safe"] as const) if (this.holder[key] === who) this.holder[key] = null;
    this.show();
  }

  finish(who: Person) {
    this.jobs++;
    this.s.prop(who, "job", "done", "success");
    this.show();
  }

  waits(who: Person, key: KeyId, tone: Tone = "warning") {
    this.s.mem(NAME[who], `waits for the ${key} key`, tone === "danger" ? "error" : "ref");
  }

  waiting(count: number, tone: Tone = "warning") {
    this.s.metric("threads waiting", count, { tone: count ? tone : "neutral" });
  }
}

/** The circle closes: both wait, and nothing ever changes again. */
function stuckForever(o: Office) {
  const { s } = o;
  o.waits("ana", "safe", "danger");
  o.waiting(1);
  s.step({
    title: "Ana wants the safe key: Ben has it",
    narrative: "Ana has the door key and now needs the safe key. It's with Ben, so she waits. She keeps **her** key while she waits.",
    insight: "Waiting is normal. Waiting **while you hold** something that others need is the risky part.",
    code: "second",
    active: ["ana", "safe"],
    packet: { edge: o.line("ana", "safe"), label: "lock()" },
    traffic: [{ edge: o.line("ana", "safe"), label: "Ben has it", tone: "danger", reverse: true, delay: 0.7 }],
  });
  o.waits("ben", "door", "danger");
  o.waiting(2, "danger");
  s.step({
    title: "Ben wants the door key: Ana has it",
    narrative: "Now Ben needs the door key. It's with Ana, so he waits too. Ana waits for Ben, and Ben waits for Ana. **Nobody will ever move again.**",
    insight: "This is a **deadlock**: a circle of waiting. No error, no crash, just silence.",
    code: "second",
    active: ["ben", "door", "ana", "safe"],
    packet: { edge: o.line("ben", "door"), label: "lock()", tone: "danger" },
    traffic: [
      { edge: o.line("ana", "door"), label: "Ana has it", tone: "danger", delay: 0.6 },
      { edge: o.line("ben", "safe"), label: "Ben has it", tone: "danger", delay: 0.6 },
    ],
  });
}

function rule(o: Office, broken: boolean) {
  o.s.mem("rule", "door key first, then safe key", "ref");
  o.s.step({
    title: "Two jobs, two keys, one rule",
    narrative: "Ana puts money into the safe, and Ben takes some out. Both need the **door key** and the **safe key**. The office has one rule: *always take the door key first*.",
    insight: broken
      ? "In code, each key is a **lock**, and the rule is an agreement about the order. It works only if everybody follows it."
      : "In code, each key is a **lock**. The rule is called **lock ordering**, and it's the simplest way to prevent a deadlock.",
    code: "rule",
    active: ["ana", "ben", "door", "safe"],
  });
}

function anaTakesDoor(o: Office) {
  o.take("ana", "door");
  o.waiting(0);
  o.s.step({
    title: "Ana takes the door key",
    narrative: "Ana follows the rule and takes the door key **first**. It's free, so she gets it at once.",
    insight: "A mutex has only one key. While Ana has it, nobody else can.",
    code: "first",
    active: ["ana", "door"],
    packet: { edge: o.line("ana", "door"), label: "lock()" },
    traffic: [{ edge: o.line("ana", "door"), label: "it's yours", tone: "success", reverse: true, delay: 0.7 }],
  });
}

function sameOrder(o: Office, fails: boolean): SimStep[] {
  const { s } = o;
  rule(o, false);
  anaTakesDoor(o);
  o.waits("ben", "door");
  o.waiting(1);
  s.step({
    title: "Ben waits, with empty hands",
    narrative: "Ben must also start with the door key. Ana has it, so he waits. Look at his hands: he holds **nothing** that Ana could need.",
    insight: "That's the whole trick. Somebody who waits with empty hands can't block anybody.",
    code: "first",
    active: ["ben", "door"],
    packet: { edge: o.line("ben", "door"), label: "lock()" },
    traffic: [{ edge: o.line("ben", "door"), label: "please wait", tone: "warning", reverse: true, delay: 0.7 }],
  });
  o.take("ana", "safe");
  s.step({
    title: "Ana takes the safe key",
    narrative: "Next, Ana needs the safe key. Nobody can have taken it, because everyone must get past the door key first.",
    insight: "Whoever gets the first lock can always get the second one, sooner or later.",
    code: "second",
    active: ["ana", "safe"],
    packet: { edge: o.line("ana", "safe"), label: "lock()" },
    traffic: [{ edge: o.line("ana", "safe"), label: "it's yours", tone: "success", reverse: true, delay: 0.7 }],
  });
  if (fails) {
    s.prop("ana", "job", "failed", "danger");
    s.mem("Ana's job", "stopped by an error", "error");
  } else o.finish("ana");
  s.step({
    title: fails ? "Ana's job fails halfway" : "Ana does her job",
    narrative: fails
      ? "The safe is jammed, and Ana's job ends with an **error**. She's still holding both keys, and Ben is still waiting for one."
      : "With both keys, Ana puts the money in. Ben is still waiting, but not for long.",
    insight: fails ? "If she just ran away with the keys, Ben would wait forever. That's another way to get stuck." : "Do only the work that really needs both locks. Everything else can happen before or after.",
    code: "work",
    active: ["ana"],
  });
  o.giveBack("ana");
  o.take("ben", "door");
  o.waiting(0);
  s.free("Ben");
  s.step({
    title: fails ? "She still gives both keys back" : "Ana gives both keys back",
    narrative: fails
      ? "The code puts the keys back in a `finally` block, which runs **even after an error**. So the door key is free, and Ben gets it."
      : "Ana hands back the safe key, then the door key. The system wakes Ben up, and he gets the door key.",
    insight: fails ? "Python's `with`, Go's `defer` and guards in C++ and Rust do the same thing for you." : "The order of giving back doesn't matter. Only the order of **taking** does.",
    code: "release",
    active: ["ana", "door", "safe", "ben"],
    packet: { edge: o.line("ana", "door"), label: "unlock()" },
    traffic: [
      { edge: o.line("ana", "safe"), label: "unlock()", delay: 0.1 },
      { edge: o.line("ben", "door"), label: "your turn", tone: "success", reverse: true, delay: 0.7 },
    ],
  });
  o.take("ben", "safe");
  o.finish("ben");
  s.step({
    title: "Ben takes the second key and works",
    narrative: "The safe key is free, so Ben takes it and does his job.",
    insight: "The two jobs ran one after the other. That costs a short wait, but it always ends.",
    code: "second",
    active: ["ben", "safe"],
    packet: { edge: o.line("ben", "safe"), label: "lock()" },
    traffic: [{ edge: o.line("ben", "safe"), label: "it's yours", tone: "success", reverse: true, delay: 0.7 }],
  });
  o.giveBack("ben");
  s.mem("a circle of waiting", "can't happen", "new");
  s.step({
    title: "No circle, no deadlock",
    narrative: fails
      ? "One job failed, but nobody got stuck. A deadlock needs a **circle**: I wait for you, and you wait for me. With one order for everybody, no circle can form."
      : "Both jobs are done. A deadlock needs a **circle**: I wait for you, and you wait for me. With one order for everybody, no circle can form.",
    insight: "Give your locks a fixed order, such as the lowest account number first. It works for 2 locks and for 200.",
    code: "result",
    active: ["ana", "ben", "door", "safe"],
    packet: { edge: o.line("ben", "door"), label: "unlock()" },
    traffic: [{ edge: o.line("ben", "safe"), label: "unlock()", delay: 0.1 }],
  });
  return s.steps;
}

function giveUp(o: Office, fails: boolean): SimStep[] {
  const { s } = o;
  s.mem("rule", "wait a moment, then give up", "ref");
  s.step({
    title: "No order, but no endless waiting",
    narrative: "Sometimes you can't agree on an order, because the locks belong to different teams. Then use another rule: *never wait forever for the second key*.",
    insight: "Many locks have a **try** version with a time limit. It answers *yes*, or *no, time is up*.",
    code: "tryFirst",
    active: ["ana", "ben", "door", "safe"],
  });
  o.take("ana", "door");
  o.take("ben", "safe");
  o.waiting(0);
  s.step({
    title: "Each takes one key",
    narrative: "Ana takes the door key first. Ben takes the safe key first. This is the dangerous start.",
    insight: "With normal locks, the next step would be a deadlock.",
    code: "tryFirst",
    active: ["ana", "ben", "door", "safe"],
    packet: { edge: o.line("ana", "door"), label: "lock()" },
    traffic: [{ edge: o.line("ben", "safe"), label: "lock()", delay: 0.1 }],
  });
  o.waits("ana", "safe");
  o.waits("ben", "door");
  o.waiting(2);
  s.step({
    title: "Both wait, but they watch the clock",
    narrative: "Each one asks for the other's key and waits at most **50 ms**. For a moment they really are stuck.",
    insight: "The time limit doesn't stop them from getting stuck. It makes sure they get out again.",
    code: "trySecond",
    active: ["ana", "ben", "door", "safe"],
    packet: { edge: o.line("ana", "safe"), label: "max 50 ms", tone: "warning" },
    traffic: [{ edge: o.line("ana", "door"), label: "Ana has it", delay: 0.6 }, { edge: o.line("ben", "safe"), label: "Ben has it", delay: 0.6 }],
  });
  o.giveBack("ana");
  o.waiting(1);
  s.mem("Ana", "gave up, tries again soon", "null");
  s.step({
    title: "Ana gives up and hands her key back",
    narrative: "Ana's time is up first. She doesn't only stop waiting, she also **gives the door key back**.",
    insight: "Giving up without handing back the first key would help nobody.",
    code: "giveUp",
    active: ["ana", "door"],
    packet: { edge: o.line("ana", "door"), label: "unlock()", tone: "warning" },
  });
  o.take("ben", "door");
  o.waiting(0);
  s.free("Ben");
  o.finish("ben");
  s.step({
    title: "Ben gets it and does his job",
    narrative: "Ben was still inside his 50 ms. He gets the door key, has both now, and takes the money out.",
    insight: "One of them had to step back, so that the other could finish.",
    code: "trySecond",
    active: ["ben", "door"],
    packet: { edge: o.line("ben", "door"), label: "it's yours", tone: "success", reverse: true },
  });
  o.giveBack("ben");
  o.take("ana", "door", "safe");
  s.free("Ana");
  if (fails) {
    s.prop("ana", "job", "failed", "danger");
    s.mem("Ana's job", "stopped by an error", "error");
  } else o.finish("ana");
  s.step({
    title: fails ? "Ana tries again, and her job fails" : "Ana waits a random moment and tries again",
    narrative: fails
      ? "After a short random pause, Ana gets both keys. Her job ends with an **error**, but `finally` gives the keys back anyway."
      : "After a short **random** pause, Ana starts from the beginning. Both keys are free now, so she gets them.",
    insight: "Without the random part, both could give up and return at the same time, again and again. That's a **livelock**: busy, but no progress.",
    code: "again",
    active: ["ana", "door", "safe"],
    packet: { edge: o.line("ana", "door"), label: "try again" },
    traffic: [
      { edge: o.line("ana", "safe"), label: "try again", delay: 0.2 },
      { edge: o.line("ana", "safe"), label: "it's yours", tone: "success", reverse: true, delay: 0.9 },
    ],
  });
  o.giveBack("ana");
  s.step({
    title: "Nobody is stuck, but it took longer",
    narrative: `${fails ? "One job is done, one failed, and nobody is stuck" : "Both jobs are done"}. The price: Ana did some work twice and lost at least 50 ms.`,
    insight: "A fixed order is better if you can have one. Use time limits when you can't.",
    code: "result",
    active: ["ana", "ben", "door", "safe"],
  });
  return s.steps;
}

function ruleBroken(o: Office): SimStep[] {
  const { s } = o;
  rule(o, true);
  anaTakesDoor(o);
  o.take("ben", "safe");
  s.mem("rule", "Ben didn't follow it", "error");
  s.step({
    title: "Ben starts with the safe key",
    narrative: "Ben is new and doesn't know the rule. He takes the **safe key** first. Nothing looks wrong yet.",
    insight: "The rule must hold in **every** place that uses both locks. One new function is enough to break it.",
    code: "first",
    active: ["ben", "safe"],
    packet: { edge: o.line("ben", "safe"), label: "lock()", tone: "danger" },
  });
  stuckForever(o);
  s.metric("CPU use", "0%", { tone: "danger", bar: 0 });
  s.metric("threads waiting", "38", { tone: "danger" });
  s.step({
    title: "Alive, but doing nothing",
    narrative: "Soon others need these keys as well, and **38 threads** stand in line. The program is running, the CPU is at 0%, and the log is empty.",
    insight: "That's how you spot it: requests hang, but the machine has nothing to do.",
    code: "second",
    active: ["door", "safe"],
  });
  s.mem("Ana", "has door, waits for safe", "error").mem("Ben", "has safe, waits for door", "error");
  s.step({
    title: "A thread dump shows the circle",
    narrative: "A **thread dump** lists every thread, what it holds and what it waits for. In Java, run `jstack`. It even prints *Found one Java-level deadlock*.",
    insight: "Take the dump **before** you restart. A restart frees the locks, but it also wipes away the proof.",
    code: "result",
    active: ["ana", "ben", "door", "safe"],
    packet: { edge: o.line("ana", "safe"), label: "waits for", tone: "danger" },
    traffic: [{ edge: o.line("ana", "door"), label: "Ana has it", tone: "danger", delay: 0.2 }, { edge: o.line("ben", "safe"), label: "Ben has it", tone: "danger", delay: 0.4 }],
  });
  s.step({
    title: "Restart now, then fix the order",
    narrative: "A restart gets everyone moving again. But the bug is still there until Ben's code takes the **door key first**, like all the others.",
    insight: "Put the ordering in **one** helper function that takes both locks. Then nobody has to remember the rule.",
    code: "rule",
    active: ["ben"],
  });
  return s.steps;
}

function build(config: PatternConfig): SimStep[] {
  const plan = readString(config, "plan", ["order", "try", "broken"], "order");
  const fails = readBool(config, "fails");
  const o = new Office(false);
  if (plan === "try") return giveUp(o, fails);
  if (plan === "broken") return ruleBroken(o);
  return sameOrder(o, fails);
}

function buildAnti(): SimStep[] {
  const o = new Office(true);
  const { s } = o;
  o.waiting(0);
  s.step({
    title: "Everyone has their own habit",
    narrative: "There's no rule in this office. Ana always takes the **door key** first. Ben always takes the **safe key** first.",
    insight: "Each function looks right when you read it alone. The mistake is only visible when you put them side by side.",
    code: "order",
    active: ["ana", "ben"],
  });
  o.take("ana", "door");
  o.take("ben", "safe");
  s.step({
    title: "Both take their first key",
    narrative: "They start at the same moment. Ana gets the door key, and Ben gets the safe key. Both are happy.",
    insight: "On most days one of them is faster and nothing happens. That's why tests don't find it.",
    code: "circle",
    active: ["ana", "ben", "door", "safe"],
    packet: { edge: o.line("ana", "door"), label: "lock()" },
    traffic: [{ edge: o.line("ben", "safe"), label: "lock()", delay: 0.1 }],
  });
  stuckForever(o);
  s.metric("threads waiting", "200 of 200", { tone: "danger" });
  s.mem("the whole shop", "no answer", "error");
  s.step({
    title: "The line grows behind them",
    narrative: "Every new request needs one of the two keys, so it waits as well. After a while **all 200 threads** hang, and the whole shop stops answering.",
    insight: "Two stuck threads can take down a whole service. A restart helps, until it happens again.",
    code: "stuck",
    active: ["ana", "ben", "door", "safe"],
  });
  return s.steps;
}

export const deadlock: PatternDefinition = {
  ...lessonInfo("deadlock"),
  intent: "Two threads each hold a lock that the other one needs, so both wait forever. Prevent it by always taking locks in the same order, or by giving up after a while.",
  controls: [
    {
      type: "select",
      key: "plan",
      label: "The rule",
      options: [
        { value: "order", label: "Same order", icon: "partition" },
        { value: "try", label: "Try, then give up", icon: "timer" },
        { value: "broken", label: "Ben ignores it", icon: "bug" },
      ],
    },
    { type: "toggle", key: "fails", label: "Ana's job fails", icon: "flame" },
  ],
  defaultConfig: { plan: "order", fails: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/deadlock"),
  anti: { title: "Everyone takes the keys in their own order", build: buildAnti },
  guide: {
    useWhen: [
      "One piece of work needs two or more locks, such as moving money between two accounts.",
      "Code that holds a lock calls other code that takes a lock too.",
      "Several database transactions change the same rows, so they can block each other.",
    ],
    avoidWhen: [
      "One lock is enough. With a single lock, two threads can't form a circle.",
      "You can avoid sharing: give the data to one thread and send it messages.",
      "You only add a time limit to hide the problem. If you know the order, fix the order.",
    ],
    related: [
      { id: "raceCondition", note: "The reason you have locks at all. Too few locks give races, badly ordered ones give deadlocks." },
      { id: "transactions", note: "Databases can deadlock on rows too. They notice it and cancel one of the transactions." },
      { id: "distributedLock", note: "A lock for many servers. Its end time works like the time limit here." },
    ],
  },
  interview: {
    pitch:
      "A deadlock is a **circle of waiting**: Ana has the door key and wants the safe key, and Ben has the safe key and wants the door key. Neither lets go, so both wait forever. The best fix is **lock ordering**: everyone takes the locks in the same order, so no circle can form. If I can't control the order, I use a **time limit**: give up, hand back the first lock, wait a random moment, and try again.",
    followUps: [
      {
        level: "beginner",
        q: "What are the four conditions for a deadlock?",
        a: "1. Only one can hold a lock at a time. 2. Someone **holds** one lock and waits for another. 3. Nobody can take a lock away from its holder. 4. The waits form a **circle**. All four must be true, so breaking just one is enough. A fixed order breaks the circle.",
      },
      {
        level: "beginner",
        q: "How is this different from a race condition?",
        a: "A race gives a **wrong result**, because two threads were not kept apart. A deadlock gives **no result**, because they keep each other waiting. Races come from missing locks, and deadlocks from locks taken in a bad order.",
      },
      {
        level: "experienced",
        q: "You move money between two accounts. How do you lock them?",
        a: "Always lock the account with the **lower number** first, no matter who sends and who receives. Otherwise A → B and B → A at the same moment can block each other. Also check for A → A, because some locks can't be taken twice by the same thread.",
      },
      {
        level: "experienced",
        q: "What are livelock and starvation?",
        a: "**Livelock**: both keep stepping aside for each other, like two people in a hallway. They're busy but don't get anywhere. A random wait fixes it. **Starvation**: one thread never gets its turn, because others are always faster. A **fair** lock, which serves in order of arrival, fixes that.",
      },
      {
        level: "experienced",
        q: "The service hangs and the CPU is at 0%. What do you do?",
        a: "I suspect waiting threads, so I take a **thread dump** before restarting: `jstack` for Java, `SIGQUIT` for a Go program, `py-spy dump` for Python. Then I look for threads that hold one lock and wait for another. If it's not a deadlock, the dump often shows everyone waiting for a slow database.",
      },
      {
        level: "senior",
        q: "What happens with deadlocks in a database?",
        a: "The database looks for the circle itself. It **cancels one transaction** with an error, and the others go on. PostgreSQL checks after a wait of 1 second by default, and MySQL's InnoDB checks right away. So the code must be ready to **run the transaction again**, and should update rows in a fixed order.",
      },
      {
        level: "senior",
        q: "Can you deadlock without two mutexes?",
        a: "Yes. A task in a full **thread pool** waits for a second task that can't start, because every thread is taken. Or two services call each other and both run out of threads. The shape is always the same: hold something limited, and wait for someone who needs it.",
      },
    ],
    tradeoffs: [
      "A fixed order is simple and always works, but every piece of code must follow it.",
      "Time limits work without an agreement, but they waste work and need a random retry.",
      "One big lock can't form a circle, but it makes everyone stand in one line.",
    ],
    numbers: [
      "PostgreSQL starts to look for a deadlock after 1 second of waiting (`deadlock_timeout`)",
      "2 stuck threads can be enough to block a pool of 200",
    ],
  },
  refactor: [
    {
      title: "Give the locks an order",
      narrative: "The door key is number 1, and the safe key is number 2. Everybody takes the lowest number first, so Ben can't start with the safe key any more.",
      insight: "Pick any order you like. It only has to be the same for everyone.",
      code: "rule",
      cut: ["ben-safe-x", "ben-door-x"],
      add: ["ben", "door", "safe"],
      wire: ["ben-door", "ben-safe"],
    },
    {
      title: "Take both in one helper",
      narrative: "Ana uses the same helper. It sorts the two locks, takes both and does the work.",
      insight: "When the order is in one place, nobody can forget it.",
      code: "second",
      cut: ["ana-door-x", "ana-safe-x"],
      add: ["ana"],
      wire: ["ana-door", "ana-safe"],
    },
    {
      title: "Always give them back",
      narrative: "Both locks are handed back in `finally`, or by a guard, even when the work fails.",
      insight: "A lock that is never returned blocks everyone, even without a circle.",
      code: "release",
      add: ["door", "safe"],
    },
  ],
};
