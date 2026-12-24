import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

const CROWD = 8;

function buyers(s: Scene) {
  for (const [id, title] of [["ana", "Ana"], ["ben", "Ben"]] as const) {
    s.infra(id, 0, 0, { caption: "buyer · a thread", title, icon: "user", props: [{ key: "sees", value: "nothing yet" }, { key: "has", value: "no ticket" }] });
  }
}

function tickets(s: Scene, left: number, sold: number) {
  const tone: Tone | undefined = sold > 1 ? "danger" : sold === 1 ? "success" : undefined;
  s.prop("tickets", "left", left, left < 0 ? "danger" : "accent").prop("tickets", "sold", sold, tone);
  s.metric("tickets sold", `${sold} of 1`, { tone: tone ?? "neutral", bar: Math.min(1, sold) });
  s.mem("left", left, left < 0 ? "error" : "value");
}

function build(config: PatternConfig): SimStep[] {
  const atomic = readString(config, "fix", ["lock", "atomic"], "lock") === "atomic";
  const many = readBool(config, "many");
  const forgot = readBool(config, "forgot");
  const others = many ? 1 + CROWD : 1;
  const theRest = many ? `Ben and ${CROWD} other buyers` : "Ben";
  const s = new Scene();
  buyers(s);
  if (many) s.infra("crowd", 0, 0, { caption: "more threads", title: `${CROWD} more buyers`, icon: "users", props: [{ key: "has", value: "no tickets" }] });
  if (forgot) s.infra("desk", 0, 0, { caption: "another thread", title: "Phone desk", icon: "phone", props: [{ key: "sees", value: "nothing yet" }] });
  if (!atomic) s.infra("lock", 0, 0, { caption: "mutex", title: "The door", icon: "lock", props: [{ key: "inside", value: "nobody" }] });
  s.infra("tickets", 0, 0, { caption: "shared memory", title: "Last ticket", icon: "badge" });
  for (const id of ["ana", "ben", ...(many ? ["crowd"] : [])]) {
    if (!atomic) s.edge(`${id}-lock`, id, "lock");
    s.edge(`${id}-tickets`, id, "tickets");
  }
  if (forgot) s.edge("desk-tickets", "desk", "tickets", { label: "no lock" });

  tickets(s, 1, 0);
  s.step({
    title: `One ticket, ${many ? "ten buyers" : "two buyers"}`,
    narrative: `One concert ticket is left. Ana${many ? ", " : " and "}${theRest} press **Buy** at the same moment. Each one runs in its own thread, and all of them use **the same number**.`,
    insight: "Buying hides two steps: **look** if a ticket is left, then **take** it. The danger is the gap between them.",
    code: "shared",
    active: ["ana", "ben", "tickets", ...(many ? ["crowd"] : [])],
    packet: { edge: "ana-tickets", label: "Buy!" },
    traffic: [{ edge: "ben-tickets", label: "Buy!", delay: 0.1 }, ...(many ? [{ edge: "crowd-tickets", label: "Buy! × 8", delay: 0.2 }] : [])],
  });

  if (atomic) {
    s.prop("ana", "sees", "1 left").prop("ben", "sees", "1 left");
    s.step({
      title: "Everybody looks: 1 left",
      narrative: "This time there's no lock. Ana reads the number: **1**. Before she can buy, Ben reads it too: **1**. Both think the ticket is theirs.",
      insight: "This is the dangerous moment. What saves us is **how** they take the ticket.",
      code: "read",
      active: ["ana", "ben", "tickets"],
      packet: { edge: "ana-tickets", label: "1", reverse: true },
      traffic: [{ edge: "ben-tickets", label: "1", reverse: true, delay: 0.3 }],
    });
    s.prop("ana", "has", "the ticket", "success");
    tickets(s, 0, 1);
    s.step({
      title: "Ana: change it only if it's still 1",
      narrative: "Ana doesn't just write 0. She says: make it 0, **but only if it's still 1**. It is, so she gets the ticket.",
      insight: "This is **compare-and-set**. The CPU checks and writes in **one step**, so nobody can get in between.",
      code: "cas",
      active: ["ana", "tickets"],
      packet: { edge: "ana-tickets", label: "1? then 0" },
      traffic: [{ edge: "ana-tickets", label: "yes ✓", tone: "success", reverse: true, delay: 0.7 }],
    });
    s.mem("failed tries", others, "error");
    s.prop("ben", "sees", "1 (too old)", "warning");
    s.step({
      title: many ? "Nine others try, and nine fail" : "Ben asks for the same, and fails",
      narrative: `${theRest} ${many ? "all send" : "sends"} the same request: *if it's still 1, make it 0*. But it's 0 now, so the answer is **no**. Nothing is changed.`,
      insight: many
        ? "Nobody had to wait in a line. But nine threads did work for nothing, and on a very busy number that adds up."
        : "Ben didn't wait for anybody. He just learned that his number was old.",
      code: "cas",
      active: ["ben", "tickets", ...(many ? ["crowd"] : [])],
      packet: { edge: "ben-tickets", label: "1? then 0" },
      traffic: [
        { edge: "ben-tickets", label: "no ✗", tone: "danger", reverse: true, delay: 0.7 },
        ...(many ? [{ edge: "crowd-tickets", label: "1? then 0", delay: 0.2 }, { edge: "crowd-tickets", label: "8 × no ✗", tone: "danger" as const, reverse: true, delay: 0.9 }] : []),
      ],
    });
    s.step({
      title: "Look again, with fresh eyes",
      narrative: `${many ? "They all go" : "Ben goes"} back to the start and look${many ? "" : "s"} again. That's why this code is a **loop**.`,
      insight: "This way is called **optimistic**: hope that nobody gets in your way, and start over if somebody did.",
      code: "retry",
      active: ["ben", "tickets", ...(many ? ["crowd"] : [])],
      packet: { edge: "ben-tickets", label: "how many now?" },
      traffic: many ? [{ edge: "crowd-tickets", label: "how many now?", delay: 0.2 }] : undefined,
    });
    s.prop("ben", "sees", "0 left").prop("ben", "has", "no ticket, sorry");
    s.step({
      title: "Sold out",
      narrative: `Now ${many ? "they see" : "Ben sees"} **0** and get${many ? "" : "s"} an honest answer: *sold out*.`,
      insight: "A clear *no* now is much better than a wrong *yes* and an angry fan at the door.",
      code: "empty",
      active: ["ben", "tickets", ...(many ? ["crowd"] : [])],
      packet: { edge: "ben-tickets", label: "0, sold out", reverse: true },
      traffic: many ? [{ edge: "crowd-tickets", label: "0, sold out", reverse: true, delay: 0.2 }] : undefined,
    });
  } else {
    s.prop("lock", "inside", "Ana", "accent");
    s.mem("lock held by", "Ana", "new");
    s.step({
      title: "Ana locks the door behind her",
      narrative: "The ticket is in a small room with **one door**. Before Ana looks, she goes in and locks it. This lock is called a **mutex**.",
      insight: "The lock doesn't protect a line of code. It protects the **number**, as long as everybody uses the door.",
      code: "lock",
      active: ["ana", "lock"],
      packet: { edge: "ana-lock", label: "lock()" },
      traffic: [{ edge: "ana-lock", label: "you're in", tone: "success", reverse: true, delay: 0.7 }],
    });
    s.prop("ben", "sees", "a locked door", "warning");
    s.prop("lock", "waiting", many ? `Ben and ${CROWD} more` : "Ben", "warning");
    s.metric("threads waiting", others, { tone: "warning" });
    s.step({
      title: many ? "Nine buyers wait in line" : "Ben finds the door locked",
      narrative: `${theRest} want${many ? "" : "s"} in too, but the door is locked. ${many ? "They" : "He"} **wait${many ? "" : "s"}**. ${many ? "" : "The system puts his thread to sleep and wakes him up later."}`.trim(),
      insight: many
        ? "One lock means one at a time. If each buyer stays in for 1 ms, the last of ten waits about 9 ms."
        : "A sleeping thread uses no CPU. It costs only time.",
      code: "lock",
      active: ["ben", "lock", ...(many ? ["crowd"] : [])],
      packet: { edge: "ben-lock", label: "lock()" },
      traffic: [
        ...(many ? [0.1, 0.25, 0.4].map((delay) => ({ edge: "crowd-lock", label: "lock()", delay })) : []),
        { edge: "ben-lock", label: "please wait", tone: "warning" as const, reverse: true, delay: 0.8 },
      ],
    });
    s.prop("ana", "sees", "1 left");
    s.step({
      title: "Ana looks: 1 left",
      narrative: "Alone in the room, Ana looks at the number: **1**. Nobody else can change it until she comes out.",
      insight: "Now the gap between looking and taking is harmless, because nobody can get into it.",
      code: "check",
      active: ["ana", "tickets"],
      packet: { edge: "ana-tickets", label: "1", reverse: true },
    });
    if (forgot) {
      s.prop("desk", "sees", "1 left", "danger");
      s.mem("phone desk", "did not lock", "error");
      s.step({
        title: "The phone desk uses the window",
        narrative: "Somebody wrote the phone sales later and **forgot the lock**. The desk looks at the number while Ana is still inside. It sees **1** too.",
        insight: "A mutex is only an agreement. It can't stop code that never asks for it.",
        code: "check",
        active: ["desk", "tickets"],
        packet: { edge: "desk-tickets", label: "1", reverse: true, tone: "danger" },
      });
    }
    s.prop("ana", "has", "the ticket", "success");
    tickets(s, 0, 1);
    s.step({
      title: "Ana takes the ticket",
      narrative: forgot
        ? "She changes the number to **0**. She used the door, so she thinks nobody got in between. She can't see the phone desk."
        : "She changes the number to **0**. Looking and taking happened as **one unit**, with nobody in between.",
      insight: "The part between lock and unlock is the **critical section**. Keep it short: never call a slow payment service in there.",
      code: "sell",
      active: ["ana", "tickets"],
      packet: { edge: "ana-tickets", label: "left = 0", tone: "success" },
    });
    s.prop("ben", "sees", "an open door");
    s.prop("lock", "inside", "Ben", "accent").prop("lock", "waiting", many ? `${CROWD} more` : "nobody");
    s.metric("threads waiting", others - 1, { tone: others > 1 ? "warning" : "neutral" });
    s.mem("lock held by", "Ben", "new");
    s.step({
      title: "Ana opens the door, Ben goes in",
      narrative: "Ana unlocks the door on her way out. The system wakes Ben up, and **he** locks it behind him.",
      insight: "Always unlock, even after an error. Use `finally`, `with`, `defer` or a guard, so you can't forget it.",
      code: "unlock",
      active: ["ana", "lock", "ben"],
      packet: { edge: "ana-lock", label: "unlock()" },
      traffic: [{ edge: "ben-lock", label: "your turn", tone: "success", reverse: true, delay: 0.6 }],
    });
    s.prop("ben", "sees", "0 left").prop("ben", "has", "no ticket, sorry");
    if (many) {
      s.prop("lock", "inside", "nobody").prop("lock", "waiting", "nobody").free("lock held by");
      s.metric("threads waiting", 0);
    }
    s.step({
      title: "Sold out",
      narrative: many
        ? "Ben sees **0** and leaves. The other eight go in one after the other, and all of them see **0** too."
        : "Ben looks at the number **after** Ana is done. He sees **0** and gets an honest answer: *sold out*.",
      insight: "A clear *no* now is much better than a wrong *yes* and an angry fan at the door.",
      code: "check",
      active: ["ben", "tickets", ...(many ? ["crowd"] : [])],
      packet: { edge: "ben-tickets", label: "0, sold out", reverse: true },
      traffic: many ? [{ edge: "crowd-tickets", label: "0, sold out", reverse: true, delay: 0.4 }] : undefined,
    });
  }

  if (!atomic) s.prop("lock", "inside", "nobody").free("lock held by");
  if (forgot) {
    if (atomic) {
      s.prop("desk", "sees", "1 (too old)", "danger");
      s.mem("phone desk", "wrote without checking", "error");
    }
    tickets(s, 0, 2);
    s.prop("desk", "did", "sold it again", "danger");
    s.step({
      title: "The phone desk sells it again",
      narrative: atomic
        ? "Somebody wrote the phone sales later. The desk had also seen **1**, and it simply **writes 0** without checking. It has sold the same ticket."
        : "The phone desk still believes in its old **1**. It writes 0 and sells the same ticket to a caller.",
      insight: "One careless path breaks the rule for everybody. Hide the number in a class, so there's no way around it.",
      code: "result",
      active: ["desk", "tickets"],
      packet: { edge: "desk-tickets", label: "left = 0", tone: "danger" },
    });
    return s.steps;
  }
  s.step({
    title: "One ticket, sold once",
    narrative: `${many ? "Ten" : "Two"} buyers, one ticket, **one** sale. It works every time, no matter who is faster.`,
    insight: atomic
      ? "Atomics fit **one** number. If several values must change together, use a lock."
      : "For a single number, an **atomic** is simpler and faster. Try it with the control above.",
    code: "result",
    active: ["ana", "tickets"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  buyers(s);
  s.infra("tickets", 0, 0, { caption: "shared memory", title: "Last ticket", icon: "badge" });
  s.edge("ana-tickets-x", "ana", "tickets", { variant: "chaos" }).edge("ben-tickets-x", "ben", "tickets", { variant: "chaos" });
  tickets(s, 1, 0);
  s.prop("ana", "sees", "1 left");
  s.step({
    title: "Ana looks: 1 left",
    narrative: "One ticket is left, and there's no lock. Ana's thread reads the number: **1**. Good, she can buy it.",
    insight: "So far everything is right. But now the system pauses her thread, for a tiny moment.",
    code: "look",
    active: ["ana", "tickets"],
    packet: { edge: "ana-tickets-x", label: "1", reverse: true },
  });
  s.prop("ana", "sees", "1 left, paused", "warning").prop("ben", "sees", "1 left");
  s.step({
    title: "Ben looks in the gap: also 1",
    narrative: "Ben's thread runs in exactly that moment. He reads the same number. Ana hasn't changed it yet, so he sees **1** as well.",
    insight: "The system may swap threads between **any** two steps. You don't choose when.",
    code: "gap",
    active: ["ben", "tickets"],
    packet: { edge: "ben-tickets-x", label: "1", reverse: true, tone: "danger" },
  });
  s.prop("ana", "has", "the ticket", "success").prop("ana", "sees", "1 left");
  tickets(s, 0, 1);
  s.step({
    title: "Ana takes it",
    narrative: "Ana's thread wakes up and carries on. It writes **0** and gives her the ticket.",
    insight: "Ben's copy of the number is now old, but nobody tells him.",
    code: "take",
    active: ["ana", "tickets"],
    packet: { edge: "ana-tickets-x", label: "left = 0" },
  });
  s.prop("ben", "has", "the same ticket", "danger");
  tickets(s, 0, 2);
  s.step({
    title: "Ben takes it as well",
    narrative: "Ben still believes in his **1**. He writes **0** too, and also gets the ticket. The number looks fine. The sales don't.",
    insight: "This is a **race condition**: the result depends on who is faster.",
    code: "again",
    active: ["ben", "tickets"],
    packet: { edge: "ben-tickets-x", label: "left = 0", tone: "danger" },
  });
  s.mem("seat 12A", "Ana and Ben", "error");
  s.metric("tests that found it", "0 of 1,000", { tone: "danger" });
  s.step({
    title: "Two people, one seat",
    narrative: "At the concert, Ana and Ben stand at the **same seat**. Your tests ran 1,000 times and never saw it, because the gap is so small.",
    insight: "These bugs hide on your laptop and come out on the busiest day. You can't test them away, so you must design them away.",
    code: "result",
    active: ["ana", "ben", "tickets"],
    packet: { edge: "ana-tickets-x", label: "my seat!", tone: "danger" },
    traffic: [{ edge: "ben-tickets-x", label: "no, mine!", tone: "danger", delay: 0.15 }],
  });
  return s.steps;
}

export const raceCondition: PatternDefinition = {
  ...lessonInfo("raceCondition"),
  intent: "When threads share data, make looking at it and changing it one step that nobody can get into, with a lock or an atomic operation.",
  controls: [
    {
      type: "select",
      key: "fix",
      label: "Protect it with",
      options: [
        { value: "lock", label: "Lock", icon: "lock" },
        { value: "atomic", label: "Atomic number", icon: "zap" },
      ],
    },
    { type: "toggle", key: "many", label: "Ten buyers", icon: "users" },
    { type: "toggle", key: "forgot", label: "One path forgets", icon: "bug" },
  ],
  defaultConfig: { fix: "lock", many: false, forgot: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/raceCondition"),
  anti: { title: "Look first, take later, no lock", build: buildAnti },
  guide: {
    useWhen: [
      "Several threads use the same data, and at least one of them changes it.",
      "Your code looks first and acts later: *if it's not there, add it*, or *if there's money, take it*.",
      "A counter, a cache or a list lives in memory and every request uses it.",
    ],
    avoidWhen: [
      "The data never changes. Reading together is always safe.",
      "Each thread can have its own data, and you add up the results at the end. No sharing, no lock.",
      "Several **servers** share the data. A lock in memory can't help there. Let the database check it.",
    ],
    related: [
      { id: "deadlock", note: "What can happen once you have two locks and take them in a different order." },
      { id: "distributedLock", note: "The same idea when the buyers are on different servers." },
      { id: "transactions", note: "The database protects rows from races, so you don't have to." },
      { id: "threads", note: "Why threads share memory at all, and how the system swaps them." },
    ],
  },
  interview: {
    pitch:
      "A race condition is a bug where the result depends on **who is faster**. The usual form is look, then act: two threads see one ticket left, and both sell it. I make the look and the change **one unit**. A **mutex** lets one thread in at a time. For a single number, an **atomic** compare-and-set does the same without a lock. The rule must hold for **every** path that uses the data.",
    followUps: [
      {
        level: "beginner",
        q: "What is a critical section?",
        a: "The part of the code that only one thread may run at a time, here *look and sell*. It starts with `lock` and ends with `unlock`. Keep it short, because everybody else waits.",
      },
      {
        level: "beginner",
        q: "Is `count++` safe with threads?",
        a: "No. It looks like one step, but it's three: read, add one, write back. Two threads can read the same 5, and both write 6. One count is lost. Use an atomic counter or a lock.",
      },
      {
        level: "experienced",
        q: "Does `volatile` fix a race in Java?",
        a: "Not this one. `volatile` makes sure that threads **see** the newest value. But looking and then writing is still two steps, so two threads can both see 1. You need `synchronized`, a lock, or an `AtomicInteger`.",
      },
      {
        level: "experienced",
        q: "Lock or atomic: how do you choose?",
        a: "An atomic is great for **one** value, such as a counter. It never puts a thread to sleep. If two values must change together, such as money and a history list, use a lock. Also use a lock if many threads fight for the same value, because then atomics fail and repeat a lot.",
      },
      {
        level: "experienced",
        q: "How do you find a race condition?",
        a: "Ordinary tests rarely hit it. Use tools that watch every shared read and write: `go test -race`, or ThreadSanitizer for C++. In tests, **force** the bad moment with a barrier. And read the code for *look, then act* on shared data. Safe Rust refuses many of these at compile time, but not look-then-act mistakes.",
      },
      {
        level: "senior",
        q: "Everybody waits for one lock. What do you do?",
        a: "First hold it for less time, and move slow calls out. Then split the data: one lock per concert instead of one for all. For data that is mostly read, use a read-write lock, or an unchanging copy that you swap in one step. Best of all, don't share: give the data to one thread and send it messages.",
      },
      {
        level: "senior",
        q: "The shop runs on 20 servers. Is a mutex enough?",
        a: "No, each server has its own memory and its own mutex. Let the **database** do it in one step: `UPDATE tickets SET left = left - 1 WHERE id = 7 AND left > 0`, and check that one row changed. That's compare-and-set, in SQL.",
      },
    ],
    tradeoffs: [
      "A lock is easy to understand and covers many values, but the others must wait.",
      "Atomics don't make anyone wait, but they fit only one value, and failed tries cost work.",
      "One big lock is simple and slow. Many small locks are fast, but you can end up in a deadlock.",
    ],
    numbers: [
      "A free lock costs tens of nanoseconds. Waiting for a taken one costs microseconds or more",
      "1 ms inside the lock = at most 1,000 buyers per second, however many cores you have",
    ],
  },
  refactor: [
    {
      title: "Put a door in front of the ticket",
      narrative: "Add one mutex. Both buyers must take it before they look at the number.",
      insight: "Only one thread can be inside, so nobody can look in the gap.",
      code: "lock",
      add: ["lock"],
      wire: ["ana-lock", "ben-lock"],
    },
    {
      title: "Look and take behind the door",
      narrative: "The free access is gone. Looking and taking now happen while the door is locked.",
      insight: "Two steps became one unit. The number can't change in the middle.",
      code: "sell",
      cut: ["ana-tickets-x", "ben-tickets-x"],
      add: ["ana", "ben", "tickets"],
      wire: ["ana-tickets", "ben-tickets"],
    },
    {
      title: "Open it, whatever happens",
      narrative: "The lock is given back in `finally`, or by the language itself when the block ends.",
      insight: "If one error left the door locked, everyone would wait forever.",
      code: "unlock",
      add: ["lock"],
    },
  ],
};
