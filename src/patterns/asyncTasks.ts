import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

/** Taking an order takes 1 minute. Cooking takes longer, and the kitchen can cook everything at once. */
const TABLES = [
  { id: "t1", title: "Table 1", dish: "soup", cooking: 10 },
  { id: "t2", title: "Table 2", dish: "salad", cooking: 5 },
  { id: "t3", title: "Table 3", dish: "pizza", cooking: 6 },
] as const;
const PEELING = 15;

function dining(s: Scene, caption: string) {
  for (const t of TABLES) s.infra(t.id, 0, 0, { caption, title: t.title, icon: "user", props: [{ key: "wants", value: t.dish }, { key: "status", value: "hungry" }] });
}

function build(config: PatternConfig): SimStep[] {
  const work = readString(config, "work", ["none", "self", "helper"], "none");
  const more = readBool(config, "more");
  const guests = more ? 6 : 3;
  const ordered = guests; // one minute for each order
  const s = new Scene();

  dining(s, "a request");
  if (more) s.infra("more", 0, 0, { caption: "+ tables 5 and 6", title: "Table 4", icon: "users", props: [{ key: "wants", value: "burgers" }, { key: "status", value: "hungry" }] });
  s.infra("waiter", 0, 0, { caption: "the loop's thread", title: "One waiter", icon: "user", props: [{ key: "doing", value: "starts work" }] });
  s.infra("kitchen", 0, 0, { caption: "network, disk, database", title: "Kitchen", icon: "flame", props: [{ key: "cooking", value: "nothing" }] });
  s.infra("list", 0, 0, { caption: "the loop's queue", title: "To-do list", icon: "partition", props: [{ key: "next", value: more ? "tables 1 to 6" : "tables 1, 2, 3" }] });
  s.infra("helper", 0, 0, { caption: "another thread", title: "Helper", icon: "cpu", props: [{ key: "doing", value: "nothing" }] });
  const all = [...TABLES.map((t) => t.id as string), ...(more ? ["more"] : [])];
  for (const id of all) s.edge(`${id}-waiter`, id, "waiter");
  s.edge("waiter-kitchen", "waiter", "kitchen").edge("kitchen-list", "kitchen", "list", { label: "bell" }).edge("waiter-list", "waiter", "list", { label: "what's next?" });
  s.edge("waiter-helper", "waiter", "helper").edge("helper-list", "helper", "list");

  const clock = (minute: number, served: number) => {
    s.metric("clock", `${minute} min`);
    s.metric("tables served", `${served} of ${guests}`, { tone: served === guests ? "success" : "neutral", bar: served / guests });
  };
  clock(0, 0);
  s.step({
    title: `One waiter, ${more ? "six" : "three"} tables`,
    narrative: `A small restaurant has **one waiter**, which means one **thread**. He works through a **to-do list**: take the next thing, do it, take the next. That's the **event loop**.`,
    insight: "One waiter can serve many tables, as long as he never stands still at one of them.",
    code: "loop",
    active: [...all, "waiter", "list"],
    packet: { edge: "t1-waiter", label: "hello!" },
    traffic: [...all.slice(1).map((id, i) => ({ edge: `${id}-waiter`, label: "hello!", delay: 0.1 * (i + 1) })), { edge: "waiter-list", label: "table 1", reverse: true, delay: 0.6 }],
  });

  s.prop("waiter", "doing", "at table 1", "accent").prop("t1", "status", "ordered", "accent").prop("kitchen", "cooking", "soup", "accent");
  s.prop("list", "next", more ? "tables 2 to 6" : "tables 2, 3");
  clock(1, 0);
  s.step({
    title: "Table 1 orders soup",
    narrative: "The waiter writes the order down and hands it to the kitchen. That takes **1 minute**. The soup needs **10**.",
    insight: "The kitchen is everything outside your program: a database, a disk, another service. Your own code only waits for it.",
    code: "start",
    active: ["t1", "waiter", "kitchen"],
    packet: { edge: "t1-waiter", label: "soup, please" },
    traffic: [{ edge: "waiter-kitchen", label: "1 soup", delay: 0.6 }],
  });

  for (const id of all) s.prop(id, "status", "ordered", "accent");
  s.prop("waiter", "doing", "takes orders", "accent").prop("kitchen", "cooking", `${guests} dishes`, "accent").prop("list", "next", "nothing");
  clock(ordered, 0);
  s.mem("table 1", "waits for the soup").mem("table 2", "waits for the salad").mem("table 3", "waits for the pizza");
  if (more) s.mem("tables 4 to 6", "wait for burgers");
  s.step({
    title: "He doesn't wait for the soup",
    narrative: `He leaves a note, *table 1: go on when the soup is ready*, and walks to the next table. After ${ordered} minutes, **${more ? "all six" : "all three"} dishes** are cooking at the same time.`,
    insight: "That note is what `await` does: **stop here, let others work, and come back when it's ready**.",
    code: "await",
    active: [...all.slice(1), "waiter", "kitchen"],
    packet: { edge: "t2-waiter", label: "salad, please" },
    traffic: [
      { edge: "t3-waiter", label: "pizza, please", delay: 0.2 },
      ...(more ? [{ edge: "more-waiter", label: "3 burgers", delay: 0.4 }] : []),
      { edge: "waiter-kitchen", label: more ? "5 more dishes" : "salad, pizza", delay: 0.7 },
    ],
  });

  if (work === "self") {
    const end = ordered + PEELING;
    s.prop("waiter", "doing", "peels potatoes", "danger");
    s.mem("the loop", `blocked until minute ${end}`, "error");
    s.step({
      title: `The waiter peels potatoes for ${PEELING} minutes`,
      narrative: `The boss gives him a long job: a mountain of potatoes. There's no waiting in it, only **work**. So he doesn't let go for ${PEELING} minutes.`,
      insight: "The loop can only switch when a task **awaits**. A long calculation never does, so it blocks everybody.",
      code: "heavy",
      active: ["waiter"],
    });
    s.prop("kitchen", "cooking", "nothing").prop("list", "next", `${guests} dishes, cold`, "danger");
    for (const id of all) s.prop(id, "status", "food gets cold", "danger");
    clock(11, 0);
    s.step({
      title: "The bell rings, and nobody comes",
      narrative: `The salad is ready at minute 7, the pizza at 9 and the soup at 11. Each one goes on the to-do list. But the waiter is **still peeling**, and the helper has nothing to do.`,
      insight: "Everything looks slow, not only the potatoes. That's the sign of a blocked event loop.",
      code: "ready",
      active: ["kitchen", "list"],
      packet: { edge: "kitchen-list", label: "salad is ready", tone: "warning" },
      traffic: [{ edge: "kitchen-list", label: "pizza is ready", tone: "warning", delay: 0.4 }, { edge: "kitchen-list", label: "soup is ready", tone: "danger", delay: 0.8 }],
    });
    s.prop("waiter", "doing", "serves", "accent").prop("list", "next", "nothing");
    for (const id of all) s.prop(id, "status", "served, cold", "warning");
    s.free("the loop");
    clock(end, guests);
    s.step({
      title: `Everybody eats cold food at minute ${end}`,
      narrative: `At minute **${end}** the waiter is free at last and serves everything at once. The salad has been ready since minute 7.`,
      insight: "In an app, one heavy request makes **every** user wait, even those who only wanted something small.",
      code: "resume",
      active: ["list", "waiter", ...all],
      packet: { edge: "waiter-list", label: `${guests} cold dishes`, tone: "warning", reverse: true },
      traffic: all.map((id, i) => ({ edge: `${id}-waiter`, label: "sorry!", tone: "warning" as const, reverse: true, delay: 0.5 + i * 0.1 })),
    });
    s.mem("fix", "give heavy work to another thread", "new");
    s.step({
      title: "Give heavy work to a helper",
      narrative: `Without the potatoes, all tables would have been served at minute **11**, not ${end}. Heavy work belongs on **another thread**. Choose **A helper peels** above to see it.`,
      insight: "Never sleep, calculate for long, or use blocking calls inside an event loop.",
      code: "helper",
      active: ["waiter"],
    });
    return s.steps;
  }

  if (work === "helper") {
    s.prop("waiter", "doing", "free", "success").prop("helper", "doing", "peels potatoes", "accent");
    s.mem("potatoes", `ready at minute ${ordered + PEELING}`);
    s.step({
      title: "The helper peels the potatoes",
      narrative: `The boss brings a mountain of potatoes, ${PEELING} minutes of pure **work**. The waiter gives them to a **helper**, who is another thread, and stays free himself.`,
      insight: "`await` works for the helper too: the loop gets a bell when the potatoes are done.",
      code: "helper",
      active: ["waiter", "helper"],
      packet: { edge: "waiter-helper", label: "please peel these" },
    });
  } else {
    s.prop("waiter", "doing", "rests", "success");
    s.step({
      title: "Nothing to do? Then rest",
      narrative: "All orders are in the kitchen, and the to-do list is empty. The waiter sits down until a **bell** rings.",
      insight: "A resting loop uses no CPU. The operating system wakes it up when an answer arrives.",
      code: "loop",
      active: ["waiter", "list"],
    });
  }

  s.prop("kitchen", "cooking", `${guests - 1} dishes`, "accent").prop("list", "next", "salad, table 2", "accent");
  clock(7, 0);
  s.step({
    title: "Ding! The salad is ready first",
    narrative: "At minute **7** the salad is ready. The kitchen rings the bell and puts *salad for table 2* on the to-do list.",
    insight: "Answers come back in **their own order**, not in the order you asked. The soup was first, but it needs longer.",
    code: "ready",
    active: ["kitchen", "list", "waiter"],
    packet: { edge: "kitchen-list", label: "salad is ready" },
    traffic: [{ edge: "waiter-list", label: "table 2", reverse: true, delay: 0.7 }],
  });
  s.prop("list", "next", "nothing").prop("t2", "status", "served", "success").prop("waiter", "doing", "at table 2", "accent");
  clock(7, 1);
  s.free("table 2");
  s.step({
    title: "He carries on where he stopped",
    narrative: "The waiter reads his note for table 2 and continues on the line **right after** `await`: he serves the salad.",
    insight: "Your code reads from top to bottom, as if it had waited. In truth, the thread did other things in between.",
    code: "resume",
    active: ["waiter", "t2"],
    packet: { edge: "t2-waiter", label: "your salad", tone: "success", reverse: true },
  });
  for (const id of all) s.prop(id, "status", "served", "success");
  s.prop("kitchen", "cooking", "nothing").prop("waiter", "doing", "free", "success");
  clock(11, guests);
  for (const name of ["table 1", "table 3", "tables 4 to 6"]) s.free(name);
  const rest = all.filter((id) => id !== "t2").reverse();
  s.step({
    title: "The others follow",
    narrative: `The pizza is ready at minute 9 and the soup at minute **11**${more ? ". The burgers come in between" : ""}. Each time the bell rings, and the waiter carries on at that table.`,
    insight: "The total is the **longest** wait, not the sum of all waits.",
    code: "resume",
    active: ["kitchen", "list", "waiter", ...rest],
    packet: { edge: "kitchen-list", label: more ? "5 dishes" : "pizza, soup" },
    traffic: [
      { edge: "waiter-list", label: "next, please", reverse: true, delay: 0.4 },
      ...rest.map((id, i) => ({ edge: `${id}-waiter`, label: id === "t3" ? "your pizza" : id === "t1" ? "your soup" : "3 burgers", tone: "success" as const, reverse: true, delay: 0.7 + i * 0.12 })),
    ],
  });
  const alone = more ? 42 : 24;
  s.metric("one by one", `${alone} min`);
  s.step({
    title: `${more ? "Six" : "Three"} tables in 11 minutes`,
    narrative: more
      ? `Twice as many tables, and still **11 minutes** with one waiter. Serving them one by one would take ${alone}.`
      : `One waiter served everyone in **11 minutes**. Serving them one by one would take ${alone}.${work === "helper" ? " The potatoes don't slow anybody down." : ""}`,
    insight: more
      ? "A waiting task needs a few kilobytes, a thread often a whole megabyte. That's how one loop can hold thousands of open connections."
      : "Async doesn't make anything **cook** faster. It only stops wasting the waiting time.",
    code: "done",
    active: ["waiter", ...all],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  dining(s, "a request");
  s.infra("waiter", 0, 0, { caption: "the only thread", title: "One waiter", icon: "user", props: [{ key: "doing", value: "at table 1" }] });
  s.infra("kitchen", 0, 0, { caption: "network, disk, database", title: "Kitchen", icon: "flame", props: [{ key: "cooking", value: "soup" }] });
  for (const t of TABLES) s.edge(`${t.id}-waiter-x`, t.id, "waiter", { variant: "chaos" });
  s.edge("waiter-kitchen-x", "waiter", "kitchen", { variant: "chaos" });
  const clock = (minute: number, served: number) => s.metric("clock", `${minute} min`, { tone: minute > 20 ? "danger" : "neutral" }).metric("tables served", `${served} of 3`);
  clock(1, 0);
  s.prop("t1", "status", "ordered");
  s.step({
    title: "Table 1 orders soup",
    narrative: "The waiter takes the order and brings it to the kitchen. That's **1 minute** of work.",
    insight: "So far it's the same as before. The difference is what he does next.",
    code: "order",
    active: ["t1", "waiter", "kitchen"],
    packet: { edge: "t1-waiter-x", label: "soup, please" },
    traffic: [{ edge: "waiter-kitchen-x", label: "1 soup", delay: 0.6 }],
  });
  s.prop("waiter", "doing", "stands and waits", "danger");
  s.prop("t2", "status", "still hungry", "warning").prop("t3", "status", "still hungry", "warning");
  s.metric("waiter stood still", "10 min", { tone: "danger" });
  clock(11, 0);
  s.step({
    title: "He stands in the kitchen and waits",
    narrative: "He looks at the pot for **10 minutes**. Tables 2 and 3 wave at him, but he doesn't see them.",
    insight: "This is a **blocking** call. The thread does nothing, and it can't do anything else either.",
    code: "wait",
    active: ["waiter", "kitchen"],
    packet: { edge: "waiter-kitchen-x", label: "ready yet?", tone: "danger" },
  });
  s.prop("t1", "status", "served", "success").prop("t2", "status", "served", "success").prop("kitchen", "cooking", "salad, then pizza");
  s.metric("waiter stood still", "15 min", { tone: "danger" });
  clock(17, 2);
  s.step({
    title: "Table 2 gets a turn, 11 minutes late",
    narrative: "Only after the soup is served can table 2 order. Its salad needs just 5 minutes, but it comes at minute **17**.",
    insight: "Each guest pays for the waiting time of everyone before.",
    code: "next",
    active: ["t2", "waiter"],
    packet: { edge: "t2-waiter-x", label: "finally!", tone: "danger" },
  });
  s.prop("t3", "status", "served at last", "danger").prop("waiter", "doing", "tired").prop("kitchen", "cooking", "nothing");
  s.metric("waiter stood still", "21 min", { tone: "danger" });
  clock(24, 3);
  s.step({
    title: "Table 3 waits 24 minutes for a pizza",
    narrative: "A 6-minute pizza took **24 minutes**. The waiter worked for 3 minutes and stood still for **21**.",
    insight: "The slow part isn't the waiter's work. It's that he never uses the waiting time.",
    code: "serve",
    active: ["t3", "waiter"],
    packet: { edge: "t3-waiter-x", label: "your pizza", tone: "danger", reverse: true },
  });
  s.mem("quick fix", "one waiter per table", "ref").mem("1,000 tables", "1,000 threads, about 1 GB", "error");
  s.step({
    title: "One waiter per table?",
    narrative: "The quick fix is a waiter for **each** table. It works for ten tables. With 1,000 tables, the restaurant is full of waiters who stand around.",
    insight: "Many threads that only wait cost memory. Often one thread that never stands still is enough.",
    code: "total",
    active: ["t1", "t2", "t3", "waiter"],
  });
  return s.steps;
}

export const asyncTasks: PatternDefinition = {
  ...lessonInfo("asyncTasks"),
  intent: "One thread runs a loop. When a task must wait for something slow, it steps aside and lets the others work, then carries on when the answer is there.",
  controls: [
    {
      type: "select",
      key: "work",
      label: "Heavy work",
      options: [
        { value: "none", label: "No heavy work", icon: "sparkles" },
        { value: "self", label: "Waiter peels", icon: "flame" },
        { value: "helper", label: "A helper peels", icon: "userPlus" },
      ],
    },
    { type: "toggle", key: "more", label: "Six tables", icon: "users" },
  ],
  defaultConfig: { work: "none", more: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/asyncTasks"),
  anti: { title: "Stand and wait at every step", build: buildAnti },
  guide: {
    useWhen: [
      "Most of the time goes into waiting: databases, other services, files or chat messages.",
      "Thousands of connections are open at once, and most of them are quiet.",
      "A screen must stay responsive while data is loading.",
    ],
    avoidWhen: [
      "The work is heavy computing. One loop uses one core, so use threads or processes for that.",
      "The libraries you need only have blocking calls. One of them can stop the whole loop.",
      "A few simple jobs run one after the other. Plain code is easier to read and to debug.",
    ],
    related: [
      { id: "threads", note: "The other way to do several things at once: more cooks instead of one clever waiter." },
      { id: "threadPool", note: "Where the heavy work goes, so that it doesn't block the loop." },
      { id: "realtime", note: "Chat and live updates keep many quiet connections open, which is perfect for an event loop." },
    ],
  },
  interview: {
    pitch:
      "Think of **one waiter and many tables**. He gives an order to the kitchen and doesn't stand there. He serves other tables and comes back when the bell rings. That's an **event loop**: one thread, one to-do list. `await` means *stop here, let others work, continue when it's ready*. It's great for **waiting** work, such as network calls. But one long calculation blocks every table, so heavy work goes to another thread.",
    followUps: [
      {
        level: "beginner",
        q: "What does `await` do?",
        a: "It pauses **this task**, not the thread. The thread goes back to the loop and does other work. When the answer arrives, the task continues on the next line. So the code reads from top to bottom, but nobody stands still.",
      },
      {
        level: "beginner",
        q: "Does async make my code faster?",
        a: "One single request isn't faster, because the soup still needs 10 minutes. But waits can **overlap**. Three waits of 10, 5 and 6 minutes take about 10 together, not 21. And one thread can handle many more requests.",
      },
      {
        level: "experienced",
        q: "What blocks an event loop, and how do you notice?",
        a: "Long calculations, big JSON files, `time.sleep`, or a library that uses blocking calls. You notice because **everything** gets slow at once, even the health check. Measure the **loop delay**: how late a timer fires. In Python, `asyncio`'s debug mode warns about steps longer than 100 ms.",
      },
      {
        level: "experienced",
        q: "Can async code have race conditions?",
        a: "Yes. There's only one thread, so nobody interrupts you **between** two awaits. But at every `await`, others may run and change the data. If you read a value, await something and then write it back, you have the same bug as with threads.",
      },
      {
        level: "experienced",
        q: "You have 10 calls to make. What's the common mistake?",
        a: "Writing `await` in a loop. Then each call waits for the one before, and you gain nothing. Start them all first, and then wait for all of them: `Promise.all` in JavaScript, `asyncio.gather` in Python. With thousands of calls, add a limit, or you'll flood the other service.",
      },
      {
        level: "senior",
        q: "Async or threads: how do you choose?",
        a: "**Async** when there are many connections that mostly wait. **Threads** when there's real computing, or when your libraries block. **Virtual threads** and goroutines give you both: simple blocking code, with a loop hidden inside the language. That's why new Java services often don't need async code any more.",
      },
      {
        level: "senior",
        q: "How does one thread know which of 10,000 connections is ready?",
        a: "It asks the operating system. Linux has `epoll` and macOS has `kqueue`: *here are my connections, wake me when something happens on any of them*. The answer lists only the ready ones, so quiet connections cost almost nothing.",
      },
    ],
    tradeoffs: [
      "One loop can hold thousands of connections with little memory, but one slow piece of code stops them all.",
      "`await` spreads: a function that awaits must be async, and so must everyone who calls it.",
      "There's less locking than with threads, but errors are harder to follow through many small steps.",
    ],
    numbers: [
      "A waiting task takes a few KB. A thread often reserves about 1 MB",
      "Rule of thumb: never keep the loop busy for more than about 10 ms at a time",
      "Waits of 10, 5 and 6 together: about 10, not 21",
    ],
  },
  refactor: [
    {
      title: "Hand over the order and walk away",
      narrative: "The waiter still brings the order to the kitchen, but he doesn't stay there. He leaves a note and goes to the next table.",
      insight: "The waiting is still there. It just doesn't hold the thread any more.",
      code: "await",
      cut: ["waiter-kitchen-x"],
      add: ["kitchen"],
      wire: ["waiter-kitchen"],
    },
    {
      title: "Add a bell and a to-do list",
      narrative: "When a dish is ready, the kitchen puts it on a list. The waiter always takes the next thing from there.",
      insight: "This circle, *do something, look at the list, do the next*, is the event loop.",
      code: "ready",
      add: ["list"],
      wire: ["kitchen-list", "waiter-list"],
    },
    {
      title: "Serve all tables at the same time",
      narrative: "Every table can order right away. The waiter goes back to each one when its bell rings.",
      insight: "The waits now overlap, so the total is the longest one, not the sum.",
      code: "resume",
      cut: ["t1-waiter-x", "t2-waiter-x", "t3-waiter-x"],
      add: ["t1", "t2", "t3", "waiter"],
      wire: ["t1-waiter", "t2-waiter", "t3-waiter"],
    },
    {
      title: "Keep a helper for heavy work",
      narrative: "Long calculations go to another thread. It rings the same bell when it's done.",
      insight: "The waiter must always stay free, because everyone depends on him.",
      code: "helper",
      add: ["helper"],
      wire: ["waiter-helper", "helper-list"],
    },
  ],
};
