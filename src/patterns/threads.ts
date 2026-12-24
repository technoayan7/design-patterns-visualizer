import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function stoves(s: Scene, count: number) {
  for (let i = 1; i <= count; i++) {
    s.infra(`core${i}`, 0, 0, { caption: "CPU core", title: `Stove ${i}`, icon: "cpu", props: [{ key: "running", value: "nobody" }] });
  }
}

function build(config: PatternConfig): SimStep[] {
  const one = readString(config, "cores", ["1", "2"], "2") === "1";
  const oven = readString(config, "work", ["stove", "oven"], "stove") === "oven";
  const crash = readBool(config, "crash");
  const s = new Scene();
  const cores = one ? 1 : 2;
  const second = one ? "core1" : "core2";
  const clock = (minute: number, busy: number, done = 0) => {
    s.metric("clock", `${minute} min`);
    s.metric("stoves in use", `${busy} of ${cores}`, { tone: busy ? "accent" : "neutral", bar: busy / cores });
    s.metric("dishes ready", `${done} of 2`, { tone: done === 2 ? "success" : "neutral", bar: done / 2 });
  };

  s.infra("main", 0, 0, { caption: "main thread", title: "Head chef", icon: "user", props: [{ key: "doing", value: "reads the order" }] });
  s.infra("shelves", 0, 0, { caption: "shared memory", title: "Shelves", icon: "memory", props: [{ key: "holds", value: "flour, tomatoes" }] });
  s.group("kitchen", { title: "Process 1: the kitchen", members: ["main", "shelves"] });
  stoves(s, cores);
  s.edge("main-core1", "main", "core1");
  s.prop("core1", "running", "head chef", "accent");
  clock(0, 1);
  s.mem("order", "pizza and pasta", "ref");
  s.step({
    title: "A program starts: a kitchen opens",
    narrative: "A running program is a **process**. Think of a kitchen with its own shelves, which are its **memory**. One cook works in it: the first **thread**.",
    insight: "Your code always runs in a thread, even if you never made one. `main` runs in the first.",
    code: "process",
    active: ["main", "shelves", "core1"],
    packet: { edge: "main-core1", label: "main()" },
  });
  s.unedge("main-core1");

  s.infra("bar", 0, 0, { caption: "another process", title: "Drinks bar", icon: "door", props: [{ key: "memory", value: "its own" }] });
  s.edge("main-bar", "main", "bar", { label: "message" });
  s.edge("bar-core", "bar", second);
  s.prop("main", "doing", "orders 2 teas");
  s.prop("core1", "running", "nobody");
  clock(0, 0);
  s.step({
    title: "Another process has its own shelves",
    narrative: "The drinks bar next door is **another process**. The chef can't reach into its shelves. He has to send a message: *two teas, please*.",
    insight: "The operating system keeps processes apart. That's safe, but sending messages is slower than sharing.",
    code: "process",
    active: ["main", "bar"],
    packet: { edge: "main-bar", label: "2 teas, please" },
  });

  const dish = oven ? "2 min + oven 8" : "10 min of work";
  for (const [id, title, food] of [["cook1", "Cook 1", "pizza"], ["cook2", "Cook 2", "pasta"]] as const) {
    s.infra(id, 0, 0, { caption: "thread", title, icon: "user", props: [{ key: "own notes", value: food }, { key: "needs", value: dish }] });
    s.edge(`main-${id}`, "main", id);
    s.edge(`shelves-${id}`, "shelves", id);
  }
  s.edge("cook1-core", "cook1", "core1").edge("cook2-core", "cook2", second);
  s.groupMembers("kitchen", ["main", "shelves", "cook1", "cook2"]);
  s.prop("main", "doing", "starts 2 cooks", "accent");
  s.mem("threads", "main, cook 1, cook 2", "new");
  s.step({
    title: "Start two more cooks",
    narrative: "Back to the food. The chef starts **two threads** in the same kitchen: one makes the pizza, the other the pasta.",
    insight: "A new thread is much cheaper than a new process: another cook, not another kitchen.",
    code: "start",
    active: ["main", "cook1", "cook2"],
    packet: { edge: "main-cook1", label: "make the pizza" },
    traffic: [{ edge: "main-cook2", label: "make the pasta", delay: 0.3 }],
  });

  s.prop("main", "doing", "waits");
  s.step({
    title: "They share the shelves",
    narrative: "Both cooks take from the **same shelves**, with no messages needed. Only the small notes in each cook's head are private: that's the thread's **stack**.",
    insight: "Sharing makes threads fast, and also dangerous. Two cooks can grab the same thing at once.",
    code: "shared",
    active: ["shelves", "cook1", "cook2"],
    packet: { edge: "shelves-cook1", label: "flour" },
    traffic: [{ edge: "shelves-cook2", label: "tomatoes", delay: 0.2 }],
  });

  if (oven) {
    s.prop("core1", "running", one ? "cook 1, then 2" : "cook 1", "accent");
    if (!one) s.prop("core2", "running", "cook 2", "accent");
    clock(one ? 4 : 2, cores);
    s.step({
      title: one ? "One stove: a little work each" : "A little work each",
      narrative: one
        ? "Each dish needs only **2 minutes** at the stove. Cook 1 goes first, then Cook 2. While Cook 2 works, the pizza is already in the oven."
        : "Each dish needs only **2 minutes** at the stove. There are two stoves, so both cooks do that part at the same time.",
      insight: "A cook can only **work** at a stove. In the same way, a thread needs a CPU core to run.",
      code: "work",
      active: ["cook1", "cook2", "core1", ...(one ? [] : ["core2"])],
      packet: { edge: "cook1-core", label: "2 min of work" },
      traffic: [{ edge: "cook2-core", label: "2 min of work", delay: one ? 0.7 : 0.1 }],
    });
  } else {
    s.prop("core1", "running", "cook 1", "accent");
    if (!one) s.prop("core2", "running", "cook 2", "accent");
    clock(5, cores);
    s.step({
      title: one ? "One stove: only one can cook" : "Two stoves: both cook at once",
      narrative: one
        ? "Both cooks need a stove, but there's only **one**. Cook 1 gets it. Cook 2 has to stand and wait for a turn."
        : "A cook can only work at a stove. A thread needs a **CPU core** in the same way. There are two, so both dishes move forward **at the same moment**.",
      insight: one
        ? "A thread needs a **CPU core** to run. More threads don't give you more cores."
        : "This is called **parallelism**: really at the same time. It needs more than one core.",
      code: "work",
      active: ["cook1", "core1", ...(one ? [] : ["cook2", "core2"])],
      packet: { edge: "cook1-core", label: "cooks pizza" },
      traffic: one ? undefined : [{ edge: "cook2-core", label: "cooks pasta", delay: 0.1 }],
    });
  }

  if (crash) {
    for (const id of ["main", "shelves", "cook1", "cook2"]) s.patchInfra(id, { status: "down" });
    s.prop("cook2", "own notes", "fire!", "danger").prop("main", "doing", "gone", "danger");
    s.prop("core1", "running", "nobody").prop(second, "running", "nobody");
    clock(6, 0);
    s.mem("threads", "all gone", "error").mem("process 1", "stopped by the system", "error");
    s.step({
      title: "Cook 2 starts a fire",
      narrative: "Cook 2 makes a terrible mistake, such as touching memory that isn't his. The system closes the **whole kitchen**. Cook 1 did nothing wrong, but his pizza is lost too.",
      insight: "Threads share everything, so a hard crash in one ends them all. An ordinary error in Java or Python ends only its own thread.",
      code: "work",
      active: ["cook2"],
    });
    s.patchInfra("bar", { status: "up" });
    s.prop(second, "running", "drinks bar", "success");
    clock(7, 1);
    s.mem("process 2", "still running", "new");
    s.step({
      title: "The drinks bar doesn't notice",
      narrative: "The bar is **another process**, with its own walls and shelves. It keeps making tea as if nothing happened.",
      insight: "This is why a browser puts websites in separate processes: one bad page shouldn't close all your tabs.",
      code: "process",
      active: ["bar", second],
      packet: { edge: "bar-core", label: "makes tea", tone: "success" },
    });
    s.remove("cook1").remove("cook2");
    s.patchInfra("main", { status: "up" }).patchInfra("shelves", { status: "up" });
    s.prop("main", "doing", "starts again", "accent").prop(second, "running", "nobody");
    s.mem("threads", "main, started again", "new").mem("process 1", "started again, order lost", "error");
    clock(8, 0);
    s.step({
      title: "The kitchen opens again",
      narrative: "The system starts process 1 again. The pizza is lost, but the tea is ready. **Threads** are cheap and share memory, but they fall together. **Processes** cost more, but one can crash alone.",
      insight: "Use threads for work that belongs together. Use a process for work you don't fully trust.",
      code: "process",
      active: ["main", "bar"],
      packet: { edge: "main-bar", label: "tea is ready", reverse: true, tone: "success" },
    });
    return s.steps;
  }

  if (oven) {
    for (const [id, food] of [["cook1", "pizza"], ["cook2", "pasta"]] as const) s.prop(id, "own notes", `${food} in oven`, "warning");
    s.prop("core1", "running", one ? "drinks bar" : "nobody", one ? "accent" : undefined);
    if (!one) s.prop("core2", "running", "drinks bar", "accent");
    clock(one ? 5 : 3, 1);
    s.step({
      title: "Waiting needs no stove",
      narrative: "Both dishes are in the oven, and the cooks only wait. They step away from the stove, so the drinks bar can use it.",
      insight: "Reading a file or asking a database is like the oven. This is **I/O-bound** work, where many threads can share few cores.",
      code: "switch",
      active: ["bar", second, "cook1", "cook2"],
      packet: { edge: "bar-core", label: "makes tea" },
    });
  } else if (one) {
    s.prop("core1", "running", "cook 2", "accent");
    s.prop("cook1", "own notes", "pizza, half done", "warning");
    clock(10, 1);
    s.mem("switches", "1 so far, many more to come");
    s.step({
      title: "Swap: take turns at the stove",
      narrative: "Cook 1 writes down where he was and steps aside. Cook 2 reads his own notes and takes over. This is a **context switch**.",
      insight: "Nothing gets cooked during a swap. A computer swaps in a few millionths of a second, but thousands of swaps add up.",
      code: "swap",
      active: ["cook1", "cook2", "core1"],
      packet: { edge: "cook1-core", label: "steps aside", reverse: true, tone: "warning" },
      traffic: [{ edge: "cook2-core", label: "cooks pasta", delay: 0.7 }],
    });
  } else {
    s.prop("core2", "running", "drinks bar", "accent");
    s.prop("cook2", "own notes", "pasta, paused", "warning");
    clock(6, 2);
    s.mem("switches", "cook 2 → bar → cook 2");
    s.step({
      title: "Swap: the bar needs a stove too",
      narrative: "The bar needs a stove for a minute. The system pauses Cook 2, who writes down where he was. Later he carries on from there. This is a **context switch**.",
      insight: "Threads and processes from all programs share the same cores. A swap is quick, but never free.",
      code: "swap",
      active: ["cook2", "bar", "core2"],
      packet: { edge: "cook2-core", label: "steps aside", reverse: true, tone: "warning" },
      traffic: [{ edge: "bar-core", label: "makes tea", delay: 0.6 }],
    });
  }

  const total = oven ? (one ? 12 : 10) : one ? 20 : 11;
  s.prop("cook1", "own notes", "pizza done", "success").prop("cook2", "own notes", "pasta done", "success");
  s.prop("core1", "running", "nobody");
  if (!one) s.prop("core2", "running", "nobody");
  s.prop("main", "doing", "has both dishes", "success");
  clock(total, 0, 2);
  s.mem("threads", "only main is left");
  const each = oven ? (one ? "The pizza is ready at minute 10, the pasta at minute **12**." : "Both are ready at minute **10**.") : one ? "They took turns until minute **20**." : "The pizza is ready at minute 10, the pasta at minute **11**, because Cook 2 was paused.";
  s.step({
    title: "Wait for both: join",
    narrative: `The chef can't serve half an order. He **joins** the cooks, which means he waits until each one is done. ${each}`,
    insight: "Forget to join, and the program may end or read the result before the work is finished.",
    code: "join",
    active: ["main", "cook1", "cook2"],
    packet: { edge: "main-cook1", label: "pizza is done", reverse: true, tone: "success" },
    traffic: [{ edge: "main-cook2", label: "pasta is done", reverse: true, tone: "success", delay: 0.3 }],
  });

  s.mem("order", `served at minute ${total}`, "new");
  s.metric("one cook alone", "20 min");
  s.step({
    title: `Served in ${total} minutes`,
    narrative: oven
      ? `One cook who waits next to the oven would need 20 minutes. Two cooks needed **${total}**, ${one ? "even with **one** stove" : "and the stoves were free most of the time"}.`
      : one
        ? "One cook alone would also need **20**. Two cooks took turns, so both dishes moved forward, but nothing was done sooner. That's **concurrency** without parallelism."
        : "One cook alone would need **20**. Two cooks at two stoves needed about half.",
    insight: oven
      ? "When the work is mostly **waiting**, extra threads help even on one core."
      : one
        ? "When the work is all **computing**, more threads than cores won't make it faster."
        : "When the work is all **computing**, start about as many threads as you have cores.",
    code: "serve",
    active: ["main"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("phone", 0, 0, { caption: "a click in the app", title: "Phone call", icon: "phone", props: [{ key: "waiting", value: "not yet" }] });
  s.infra("main", 0, 0, { caption: "the only thread", title: "The only cook", icon: "user", props: [{ key: "doing", value: "pizza" }] });
  stoves(s, 2);
  s.edge("phone-main-x", "phone", "main", { variant: "chaos" });
  s.edge("main-core1-x", "main", "core1", { variant: "chaos" });
  s.edge("main-core2-x", "main", "core2", { variant: "chaos", label: "never used" });
  s.prop("core1", "running", "the only cook", "accent");
  s.metric("clock", "2 min").metric("dishes ready", "0 of 2");
  s.step({
    title: "One cook does everything",
    narrative: "Pizza, pasta and the phone are all jobs for **one cook**. He starts with the pizza: 2 minutes at the stove.",
    insight: "This is how every program starts: one thread, one thing after another. It's fine until something is slow.",
    code: "first",
    active: ["main", "core1"],
    packet: { edge: "main-core1-x", label: "2 min of work" },
  });
  s.prop("main", "doing", "watches the oven", "warning").prop("core1", "running", "nobody");
  s.metric("clock", "10 min").metric("dishes ready", "1 of 2");
  s.step({
    title: "Eight minutes next to the oven",
    narrative: "The pizza goes into the oven, and the cook **stands there and watches it** for 8 minutes. The pasta hasn't even started.",
    insight: "Most programs spend their time like this: waiting for a disk, a database or another service.",
    code: "wait",
    active: ["main"],
  });
  s.prop("main", "doing", "pasta").prop("phone", "waiting", "0 min").prop("core1", "running", "the only cook", "accent");
  s.metric("clock", "12 min");
  s.step({
    title: "The phone rings",
    narrative: "Now the pasta gets its 2 minutes of work. At minute **12** the phone rings, just as the pasta goes into the oven.",
    insight: "The new job can't cut in. It must wait until everything before it is done.",
    code: "second",
    active: ["phone", "main", "core1"],
    packet: { edge: "phone-main-x", label: "ring ring", tone: "danger" },
  });
  s.prop("main", "doing", "watches the oven", "warning").prop("phone", "waiting", "8 min, hung up", "danger").prop("core1", "running", "nobody");
  s.metric("clock", "20 min", { tone: "danger" }).metric("dishes ready", "2 of 2");
  s.mem("caller", "gave up", "error");
  s.step({
    title: "Nobody answers for 8 minutes",
    narrative: "The cook watches the oven again. He picks up the phone at minute **20**, but the caller is long gone.",
    insight: "In an app this is the **frozen window**: you click, and nothing happens, because its only thread is busy.",
    code: "phone",
    active: ["phone", "main"],
    packet: { edge: "phone-main-x", label: "hello…?", tone: "danger" },
  });
  s.prop("core2", "running", "never used", "danger");
  s.mem("stove 2", "paid for, never used", "error");
  s.step({
    title: "And a stove stood empty",
    narrative: "Two dishes took **20 minutes**, and the second stove was never used. A bigger computer would not help this program.",
    insight: "New computers get more cores, not much faster ones. A program with one thread can use only one of them.",
    code: "idle",
    active: ["core2"],
  });
  return s.steps;
}

export const threads: PatternDefinition = {
  ...lessonInfo("threads"),
  intent: "A process is a running program with its own memory. Threads are workers inside it that share that memory, so several jobs can move forward at once.",
  controls: [
    {
      type: "select",
      key: "cores",
      label: "CPU cores",
      options: [
        { value: "1", label: "One stove", icon: "cpu" },
        { value: "2", label: "Two stoves", icon: "cpu" },
      ],
    },
    {
      type: "select",
      key: "work",
      label: "Kind of work",
      options: [
        { value: "stove", label: "All work", icon: "flame" },
        { value: "oven", label: "Mostly waiting", icon: "timer" },
      ],
    },
    { type: "toggle", key: "crash", label: "A cook crashes", icon: "flame" },
  ],
  defaultConfig: { cores: "2", work: "stove", crash: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/threads"),
  anti: { title: "One cook does everything", build: buildAnti },
  guide: {
    useWhen: [
      "Heavy computing can be cut into parts, such as resizing 1,000 photos. Use about one thread per core.",
      "A few jobs spend their time waiting for a file, a database or another service.",
      "An app window must keep reacting while slow work runs in the background.",
    ],
    avoidWhen: [
      "The job is short. Starting a thread can cost more than the work itself.",
      "Thousands of jobs only wait. Use async code, goroutines or virtual threads, which are much lighter.",
      "One part may crash or can't be trusted. Give it its own process.",
    ],
    related: [
      { id: "raceCondition", note: "What goes wrong when two threads change the same data at the same time." },
      { id: "threadPool", note: "Keep a few threads and reuse them, instead of starting a new one for every job." },
      { id: "asyncTasks", note: "One thread handles many jobs that mostly wait, without a thread for each." },
    ],
  },
  interview: {
    pitch:
      "A **process** is a running program with its own memory, like a kitchen with its own shelves. **Threads** are the cooks in it: they share the shelves, but each has a private stack. A thread needs a CPU core to run. On one core, threads take turns, which is **concurrency**. On several cores they really run at the same time, which is **parallelism**. Sharing makes threads fast, but shared data needs protection.",
    followUps: [
      {
        level: "beginner",
        q: "What is the difference between a process and a thread?",
        a: "A process has its **own memory**. Threads live inside a process and **share** its memory. A thread is cheaper to start and can share data directly. But a hard crash in one thread takes the whole process down, while other processes keep running.",
      },
      {
        level: "beginner",
        q: "Concurrency vs parallelism?",
        a: "**Concurrency**: several jobs are in progress, and they may take turns, like two cooks at one stove. **Parallelism**: they run at the very same moment, like two cooks at two stoves. You can have the first with one core. The second needs more.",
      },
      {
        level: "experienced",
        q: "How many threads should I start?",
        a: "It depends on the work. For **CPU-bound** work, about one per core, because more would only take turns. For **I/O-bound** work, many more, because most of them are waiting. A common start is `cores × (1 + wait time / work time)`. Then measure.",
      },
      {
        level: "experienced",
        q: "Do threads make Python faster?",
        a: "For waiting, yes. For computing, usually not: in the standard build, the **GIL** (one global lock) lets only one thread run Python code at a time. For heavy computing use `multiprocessing`, or libraries like NumPy that let go of the lock. There's also an optional **free-threaded** build without the GIL. It's officially supported since Python 3.14, but some libraries aren't ready for it.",
      },
      {
        level: "experienced",
        q: "What does a context switch cost?",
        a: "The system saves one thread's place and loads another's, which takes a few microseconds. The hidden cost is often bigger: the new thread's data isn't in the CPU's fast memory yet. With thousands of busy threads, the machine can spend much of its time swapping.",
      },
      {
        level: "senior",
        q: "What are virtual threads and goroutines?",
        a: "Very light threads run by the **language**, not by the operating system. Many of them share a few real threads. When one waits for the network, it steps off and another one steps on. So you can have a million of them and still write simple, blocking code. Java has virtual threads since version 21. They help with **waiting**, not with heavy computing.",
      },
      {
        level: "senior",
        q: "When do you choose processes over threads?",
        a: "When one part must be able to crash alone, or runs code you don't trust. Browsers put sites in separate processes, and PostgreSQL uses one process per connection. The price is more memory, and copying data between them.",
      },
    ],
    tradeoffs: [
      "Threads share memory, which is fast. It also means every shared value needs care.",
      "More threads use more cores, but past the number of cores, computing gets no faster.",
      "Processes are safer to separate, but heavier to start and slower to talk to.",
    ],
    numbers: [
      "Default stack: 1 MB for a Java thread on 64-bit Linux, about 2 KB to start for a goroutine",
      "A context switch takes a few microseconds",
      "100 ms of waiting and 10 ms of work on 4 cores: about 4 × (1 + 10) = 44 threads",
    ],
  },
  refactor: [
    {
      title: "Give each dish its own cook",
      narrative: "The only cook becomes the head chef. He starts **two threads**, one for each dish, and is free again right away.",
      insight: "The slow jobs moved off the first thread, so it can react to a new call.",
      code: "start",
      cut: ["main-core1-x", "phone"],
      add: ["main", "cook1", "cook2"],
      wire: ["main-cook1", "main-cook2"],
    },
    {
      title: "Use both stoves",
      narrative: "Each cook gets a stove. The system decides which thread runs on which core. You only provide the threads.",
      insight: "The second core was there all along. Now something uses it.",
      code: "work",
      cut: ["main-core2-x"],
      add: ["core1", "core2"],
      wire: ["cook1-core", "cook2-core"],
    },
    {
      title: "Share the shelves",
      narrative: "Both cooks read the same shelves. Nothing has to be copied or sent.",
      insight: "Reading together is safe. As soon as one of them **writes**, you need a lock.",
      code: "shared",
      add: ["shelves"],
      wire: ["shelves-cook1", "shelves-cook2"],
    },
    {
      title: "Keep separate work in its own process",
      narrative: "The drinks bar stays another process. It gets messages from the kitchen and can crash alone.",
      insight: "Not everything should be a thread. Walls are useful too.",
      code: "process",
      add: ["kitchen", "bar"],
      wire: ["main-bar", "bar-core"],
    },
  ],
};
