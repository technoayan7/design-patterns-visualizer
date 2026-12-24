import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const ROOM = 4;
const MINUTES = 3;
const SLOW_MINUTES = 12;

interface Counter {
  busyWith: number | null;
  until: number;
}

/** Plays the day minute by minute, so that every number on the screen is really true. */
class Shop {
  minute = 0;
  served = 0;
  away = 0;
  helped = 0;
  line: number[] = [];
  /** Customers who stand outside while the doorman serves one himself. */
  outside: number[] = [];
  doorman: Counter = { busyWith: null, until: 0 };
  readonly counters: Counter[];

  constructor(size: number, private readonly slow: boolean, private readonly callerHelps: boolean) {
    this.counters = Array.from({ length: size }, () => ({ busyWith: null, until: 0 }));
  }

  private start(at: Counter, customer: number) {
    at.busyWith = customer;
    at.until = this.minute + (this.slow && customer === 1 ? SLOW_MINUTES : MINUTES);
  }

  /** Lets people in one by one. Stops when the doorman is busy himself. */
  arrive(customers: number[]) {
    this.outside.push(...customers);
    while (this.outside.length && this.doorman.busyWith === null) {
      const customer = this.outside.shift()!;
      const free = this.counters.find((c) => c.busyWith === null);
      if (free && !this.line.length) this.start(free, customer);
      else if (this.line.length < ROOM) this.line.push(customer);
      else if (this.callerHelps) {
        this.start(this.doorman, customer);
        this.helped++;
      } else this.away++;
    }
  }

  get finished() {
    return !this.line.length && !this.outside.length && [...this.counters, this.doorman].every((c) => c.busyWith === null);
  }

  /** Jumps to the next moment when somebody is done. */
  next() {
    const busy = [...this.counters, this.doorman].filter((c) => c.busyWith !== null);
    this.minute = Math.min(...busy.map((c) => c.until));
    for (const c of busy) {
      if (c.until !== this.minute) continue;
      c.busyWith = null;
      this.served++;
    }
    for (const c of this.counters) if (c.busyWith === null && this.line.length) this.start(c, this.line.shift()!);
    this.arrive([]);
  }
}

/** "5 and 6", "5 to 8", or just how many if some numbers in between are missing. */
function range(ids: number[]) {
  const [first, last] = [ids[0], ids[ids.length - 1]];
  if (ids.length === 1) return `${first}`;
  return ids.length === 2 ? `${first} and ${last}` : `${first} to ${last}`;
}

function people(ids: number[]) {
  if (!ids.length) return "nobody";
  const gap = ids[ids.length - 1] - ids[0] !== ids.length - 1;
  return gap ? `${ids.length} people` : `no. ${range(ids)}`;
}

function build(config: PatternConfig): SimStep[] {
  const size = readString(config, "size", ["2", "4"], "4") === "2" ? 2 : 4;
  const load = readString(config, "load", ["normal", "reject", "caller"], "normal");
  const slow = readBool(config, "slow");
  const total = load === "normal" ? 6 : 10;
  const word = size === 2 ? "two" : "four";
  const shop = new Shop(size, slow, load === "caller");
  const ids = Array.from({ length: size }, (_, i) => `w${i + 1}`);
  const s = new Scene();

  const show = () => {
    shop.counters.forEach((c, i) => {
      const stuck = slow && c.busyWith === 1;
      s.prop(ids[i], "serves", c.busyWith === null ? "nobody" : `no. ${c.busyWith}`, c.busyWith === null ? undefined : stuck ? "warning" : "accent");
    });
    const waiting = shop.line.length;
    s.prop("line", "waiting", people(shop.line), waiting ? "accent" : undefined).prop("line", "places", `${waiting} of ${ROOM} taken`, waiting === ROOM ? "warning" : undefined);
    s.metric("clock", `${shop.minute} min`);
    s.metric("served", `${shop.served} of ${total}`, { tone: shop.served === total ? "success" : "neutral", bar: shop.served / total });
    s.metric("in line", `${waiting} of ${ROOM}`, { tone: waiting === ROOM ? "warning" : "neutral", bar: waiting / ROOM });
    if (shop.away) s.metric("turned away", shop.away, { tone: "danger" });
  };

  s.infra("in", 0, 0, { caption: "the calling thread", title: "Shop door", icon: "users", props: [{ key: "arriving", value: "nobody yet" }] });
  s.infra("line", 0, 0, { caption: "queue of tasks", title: "One line", icon: "partition" });
  for (const [i, id] of ids.entries()) {
    s.infra(id, 0, 0, { caption: `thread ${i + 1}`, title: `Counter ${i + 1}`, icon: "cart" });
    s.edge(`line-${id}`, "line", id);
  }
  s.edge("in-line", "in", "line", { label: "submit" });
  s.group("pool", { title: `Pool: ${size} threads`, members: ids, icon: "cpu" });
  show();
  s.mem("threads", size, "new");
  s.step({
    title: `Open ${word} counters once`,
    narrative: `In the morning the shop opens **${word} checkout counters**. They stay open all day. Each counter is a **thread**, and together they are the **pool**.`,
    insight: "Starting a thread costs time and memory. A pool pays that price once and uses the same threads again and again.",
    code: "pool",
    active: ids,
  });

  const names = Array.from({ length: total }, (_, i) => i + 1);
  shop.arrive(names.slice(0, size));
  s.prop("in", "arriving", people(names.slice(0, size)), "accent");
  show();
  s.step({
    title: "The first customers go straight to a counter",
    narrative: `Customers ${range(names.slice(0, size))} arrive. Every counter is free, so nobody has to wait. In code, each customer is a **task**: a small piece of work.`,
    insight: "The door doesn't choose a counter. It hands over the task, and the pool finds a free thread.",
    code: "submit",
    active: ["in", "line", ...ids],
    packet: { edge: "in-line", label: `${size} customers` },
    traffic: ids.map((id, i) => ({ edge: `line-${id}`, label: `no. ${i + 1}`, delay: 0.6 + i * 0.1 })),
  });

  const later = names.slice(size);
  const fitting = later.slice(0, ROOM);
  shop.arrive(fitting);
  s.prop("in", "arriving", people(fitting), "accent");
  show();
  s.step({
    title: "The others wait in one line",
    narrative: `Customers ${range(fitting)} find all counters busy, so they wait in **one line** for all counters. The line is a **queue** with ${ROOM} places.`,
    insight: "One line for everybody is fair. You never stand behind the slowest customer while another counter is free.",
    code: "queue",
    active: ["in", "line"],
    packet: { edge: "in-line", label: `${fitting.length} customers` },
  });

  const extra = later.slice(ROOM);
  if (extra.length) {
    shop.arrive(extra);
    if (load === "reject") {
      s.prop("in", "sent home", people(extra), "danger");
      show();
      s.mem("no. " + extra.join(", "), "please come back later", "error");
      s.step({
        title: `The line is full: ${extra.length} are turned away`,
        narrative: `Ten people came at once. ${size} are at the counters and ${ROOM} are in line, so there's no room for the last ${extra.length}. The pool **says no** right away.`,
        insight: "A quick *no* is better than a line that grows forever. A web service answers *503, try again later*.",
        code: "full",
        active: ["in", "line"],
        packet: { edge: "in-line", label: `${extra.length} more`, tone: "warning" },
        traffic: [{ edge: "in-line", label: "full, sorry", tone: "danger", reverse: true, delay: 0.7 }],
      });
    } else {
      s.prop("in", "serves", `no. ${shop.doorman.busyWith}`, "warning").prop("in", "arriving", `${people(shop.outside)} outside`, "warning");
      show();
      s.mem("doorman", `serves no. ${shop.doorman.busyWith} himself`, "ref");
      s.step({
        title: "The line is full: the doorman helps",
        narrative: `There's no room for customer ${shop.doorman.busyWith}. So the doorman, the thread that brought the task, **serves this customer himself**. Meanwhile he can't let anyone else in.`,
        insight: "This slows the door down exactly when the shop is full. That's a gentle form of **backpressure**.",
        code: "caller",
        active: ["in", "line"],
        packet: { edge: "in-line", label: `no. ${shop.doorman.busyWith}`, tone: "warning" },
        traffic: [{ edge: "in-line", label: "you do it", tone: "warning", reverse: true, delay: 0.7 }],
      });
    }
  }

  const before = shop.counters.map((c) => c.busyWith);
  shop.next();
  const moved = ids.filter((_, i) => shop.counters[i].busyWith !== null && shop.counters[i].busyWith !== before[i]);
  if (load !== "reject") s.prop("in", "arriving", shop.outside.length ? `${people(shop.outside)} outside` : "nobody");
  if (shop.helped) s.prop("in", "serves", shop.doorman.busyWith === null ? "nobody" : `no. ${shop.doorman.busyWith}`);
  show();
  s.step({
    title: "Next, please",
    narrative: `After ${MINUTES} minutes, ${slow ? `${size === 2 ? "one counter is" : "three counters are"} free` : "the counters are free"} again. Nobody closes. Each free counter **takes the next customer** from the line.`,
    insight: "Every thread runs a small loop: take a task, do it, take the next. If the line is empty, it sleeps and uses no CPU.",
    code: "take",
    active: ["line", ...moved],
    packet: { edge: `line-${moved[0]}`, label: `no. ${shop.counters[ids.indexOf(moved[0])].busyWith}` },
    traffic: moved.slice(1).map((id, i) => ({ edge: `line-${id}`, label: `no. ${shop.counters[ids.indexOf(id)].busyWith}`, delay: 0.15 * (i + 1) })),
  });

  if (slow) {
    while (shop.minute < 6) shop.next();
    show();
    s.mem("counter 1", "stuck until minute 12", "error");
    s.step({
      title: "One slow customer blocks one counter",
      narrative: `Customer 1 has a trolley full of problems and needs **${SLOW_MINUTES} minutes**. Counter 1 is stuck, but the ${size === 2 ? "other one keeps" : "other three keep"} going.`,
      insight: size === 2 ? "With two threads, one slow task takes away half of your shop. Give slow calls a **time limit**." : "Four slow tasks would block the whole pool. Give slow calls a **time limit**, or their own pool.",
      code: "work",
      active: ["w1"],
    });
  }

  while (!shop.finished) shop.next();
  s.prop("in", "arriving", "nobody");
  if (shop.helped) s.prop("in", "serves", "nobody");
  show();
  s.mem("threads", `${size}, all resting`);
  s.step({
    title: "The line is empty again",
    narrative:
      load === "reject"
        ? `At minute **${shop.minute}** all **${shop.served}** customers inside are served. ${shop.away} came at a bad time and must try again.`
        : `At minute **${shop.minute}** all **${total}** customers are served${shop.helped ? `, ${shop.helped === 1 ? "one" : shop.helped} of them by the doorman` : ""}. The shop needed only ${word} counters, not ${total}.`,
    insight: "A pool turns a sudden rush into a short wait. The number of threads never grows.",
    code: "work",
    active: [...ids, "line"],
    packet: { edge: "line-w1", label: "done", tone: "success", reverse: true },
    traffic: ids.slice(1).map((id, i) => ({ edge: `line-${id}`, label: "done", tone: "success" as const, reverse: true, delay: 0.1 * (i + 1) })),
  });

  for (const id of ids) s.prop(id, "serves", "closed");
  s.prop("in", "arriving", "door is closed", "warning");
  s.mem("threads", 0, "null");
  s.step({
    title: "Closing time: shut down politely",
    narrative: "In the evening the shop closes the door first: **no new customers**. Everyone inside is still served, and then the counters close.",
    insight: "Do the same when you update a service: stop taking work, finish what you have, then exit. This is a **graceful shutdown**.",
    code: "shutdown",
    active: ["in", "line", ...ids],
    packet: { edge: "in-line", label: "we're closing" },
  });

  s.mem("only computing", "about 1 thread per core", "ref").mem("mostly waiting", "many threads per core", "ref");
  s.step({
    title: "How many counters?",
    narrative:
      size === 2
        ? `With **two** counters the day took ${shop.minute} minutes. Four counters would be faster, but only if the computer has the cores, or if the work is mostly waiting.`
        : "Is the work all **computing**? Then use about one thread per CPU core. Is it mostly **waiting**, for a database for example? Then use more, because waiting threads need no core.",
    insight: "There's no magic number. Start with a guess, watch the line, and change one thing at a time.",
    code: "result",
    active: ids,
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("in", 0, 0, { caption: "requests", title: "Shop door", icon: "users", props: [{ key: "arriving", value: "no. 1" }] });
  s.infra("c1", 0, 0, { caption: "new thread", title: "Cashier 1", icon: "userPlus", props: [{ key: "serves", value: "no. 1" }] });
  s.infra("cores", 0, 0, { caption: "4 CPU cores", title: "4 cash registers", icon: "cpu", props: [{ key: "in use", value: "1 of 4" }] });
  s.edge("in-c1-x", "in", "c1", { variant: "chaos" }).edge("c1-cores-x", "c1", "cores", { variant: "chaos" });
  const memory = (used: number) => {
    s.metric("threads", used, { tone: used > 60 ? "danger" : "neutral" });
    s.metric("memory", `${used} of 64 MB`, { tone: used > 60 ? "danger" : used > 30 ? "warning" : "neutral", bar: used / 64 });
  };
  memory(1);
  s.step({
    title: "Hire a new cashier for every customer",
    narrative: "A customer comes in. The shop hires a **new cashier**, who serves this one person and is then sent home.",
    insight: "It's the simplest code: a new thread for each request. With a few customers it even works well.",
    code: "hire",
    active: ["in", "c1", "cores"],
    packet: { edge: "in-c1-x", label: "no. 1" },
    traffic: [{ edge: "c1-cores-x", label: "works", delay: 0.6 }],
  });

  s.infra("c2", 0, 0, { caption: "new thread", title: "Cashier 2", icon: "userPlus", props: [{ key: "serves", value: "no. 2" }] });
  s.infra("more", 0, 0, { caption: "new threads", title: "38 more cashiers", icon: "users", props: [{ key: "serve", value: "no. 3 to 40" }] });
  s.edge("in-c2-x", "in", "c2", { variant: "chaos" }).edge("in-more-x", "in", "more", { variant: "chaos" });
  s.edge("c2-cores-x", "c2", "cores", { variant: "chaos" }).edge("more-cores-x", "more", "cores", { variant: "chaos" });
  s.prop("in", "arriving", "no. 2 to 40").prop("cores", "in use", "4 of 4", "warning").prop("cores", "waiting", "36 cashiers", "warning");
  memory(40);
  s.step({
    title: "Rush hour: 40 cashiers, 4 registers",
    narrative: "Now there are **40 cashiers** for 4 registers. They push each other aside and take turns, and every customer waits longer.",
    insight: "Threads need CPU cores to work. The extra ones only add waiting and swapping.",
    code: "loop",
    active: ["in", "c1", "c2", "more", "cores"],
    packet: { edge: "in-more-x", label: "38 customers", tone: "danger" },
    traffic: [
      { edge: "in-c2-x", label: "no. 2", delay: 0.1 },
      { edge: "c2-cores-x", label: "my turn!", tone: "danger", delay: 0.6 },
      { edge: "more-cores-x", label: "no, mine!", tone: "danger", delay: 0.7 },
    ],
  });

  s.patchInfra("more", { title: "62 more cashiers" });
  s.prop("more", "serve", "no. 3 to 64", "danger").prop("in", "arriving", "no. 41 to 64").prop("cores", "waiting", "60 cashiers", "danger");
  memory(64);
  s.step({
    title: "The shop is full of cashiers",
    narrative: "Every cashier needs space: here **1 MB of memory** each. This small shop has 64 MB, and now 64 cashiers stand in it.",
    insight: "Nobody ever says *stop*. The number of threads depends on your visitors, not on your computer.",
    code: "full",
    active: ["in", "more"],
    packet: { edge: "in-more-x", label: "24 customers", tone: "danger" },
  });

  for (const id of ["c1", "c2", "more", "cores"]) s.patchInfra(id, { status: "down" });
  s.prop("in", "arriving", "no. 65", "danger");
  s.mem("error", "can't create a new thread", "error");
  s.step({
    title: "Customer 65: crash",
    narrative: "Customer 65 needs one more thread, but there's **no memory left**. The program stops, for everyone.",
    insight: "In Java you'd see `OutOfMemoryError: unable to create native thread`.",
    code: "crash",
    active: ["in"],
    packet: { edge: "in-more-x", label: "no. 65", tone: "danger" },
  });
  s.metric("customers lost", 65, { tone: "danger" });
  s.step({
    title: "Everyone loses their shopping",
    narrative: "The 64 people inside were almost done. Now they lose everything, and so does number 65. All of them come back at once and **start the next rush**.",
    insight: "One customer too many should cost you one customer, not the whole shop.",
    code: "lost",
    active: ["in"],
  });
  return s.steps;
}

export const threadPool: PatternDefinition = {
  ...lessonInfo("threadPool"),
  intent: "Keep a fixed set of threads that take tasks from one queue. Threads are reused, a rush becomes a short wait, and a full queue says no before memory runs out.",
  controls: [
    {
      type: "select",
      key: "load",
      label: "Customers",
      options: [
        { value: "normal", label: "Calm", icon: "users" },
        { value: "reject", label: "Rush: say no", icon: "door" },
        { value: "caller", label: "Rush: help", icon: "userPlus" },
      ],
    },
    {
      type: "select",
      key: "size",
      label: "Pool size",
      options: [
        { value: "2", label: "Pool 2", icon: "cpu" },
        { value: "4", label: "Pool 4", icon: "cpu" },
      ],
    },
    { type: "toggle", key: "slow", label: "Slow task", icon: "timer" },
  ],
  defaultConfig: { load: "normal", size: "4", slow: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/threadPool"),
  anti: { title: "A new thread for every request", build: buildAnti },
  guide: {
    useWhen: [
      "Many small tasks arrive all the time, such as web requests, emails to send or pictures to resize.",
      "You want a hard limit on how much runs at once, to protect memory or a database.",
      "Starting a thread costs a lot compared with the task itself.",
    ],
    avoidWhen: [
      "Tasks wait for other tasks in the same pool. If all threads wait, nothing can ever finish.",
      "Thousands of tasks only wait for the network. Virtual threads, goroutines or async code fit better.",
      "Work must survive a crash. A queue in memory is lost, so use a real message queue.",
    ],
    related: [
      { id: "threads", note: "What a thread is, and why having more of them than cores doesn't always help." },
      { id: "asyncTasks", note: "Another way to serve many: one thread that never stands still while it waits." },
      { id: "pubSub", note: "A queue between services, which keeps the tasks even if a server crashes." },
    ],
  },
  interview: {
    pitch:
      "A thread pool is like a shop with **four checkout counters and one line**. A fixed set of threads takes tasks from one queue, does them, and comes back for the next. Threads are **reused**, so I don't pay to start one for each request. The queue has a **limit**: when it's full, I say no, let the caller do the work, or make the caller wait. So a rush can't eat all the memory.",
    followUps: [
      {
        level: "beginner",
        q: "Why not start a new thread for every request?",
        a: "Each thread costs memory and some time to start, and all of them fight for the same few CPU cores. With enough visitors you run out of memory, and the program stops for everyone. A pool puts a limit on that.",
      },
      {
        level: "beginner",
        q: "What happens when the queue is full?",
        a: "You choose. **Reject**: say no quickly, for example with HTTP 503. **Caller runs**: the thread that brought the task does it itself, which slows down new work. **Block**: the caller waits until there's room. Growing the queue without a limit is the one bad answer.",
      },
      {
        level: "experienced",
        q: "How do you choose the pool size?",
        a: "For **computing**, about one thread per core. For work that mostly **waits**, a good start is `cores × (1 + wait time / work time)`. With 4 cores, 90 ms of waiting and 10 ms of work: 4 × (1 + 9) = 40. Then test it. Also check the next limit: 40 threads don't help if the database allows 10 connections.",
      },
      {
        level: "experienced",
        q: "What's the trap in Java's `newFixedThreadPool`?",
        a: "Its queue has **no limit**. If tasks come in faster than they are done, the queue grows until memory runs out. Build a `ThreadPoolExecutor` yourself, with an `ArrayBlockingQueue` and a rule for when it's full. By the way, it starts extra threads above the core size only when the queue is **full**, which surprises many people.",
      },
      {
        level: "experienced",
        q: "How do you shut a pool down?",
        a: "Stop taking new tasks, finish the ones inside, and wait with a time limit. In Java that's `shutdown()`, then `awaitTermination()`, and `shutdownNow()` if it takes too long. On Kubernetes this starts at `SIGTERM`, and by default you have 30 seconds.",
      },
      {
        level: "senior",
        q: "One slow service makes the whole pool stop. How do you prevent it?",
        a: "Set a **time limit** on every call, so a thread always comes back. Give the slow service its **own small pool**, so it can use up only its own threads. This is called a **bulkhead**, like the walls inside a ship. Add a circuit breaker to stop calling it when it's down.",
      },
      {
        level: "senior",
        q: "Which numbers do you watch?",
        a: "The **time tasks wait in line**, the length of the queue, how many threads are busy, and how many tasks are turned away. The waiting time tells you most, because users feel it. If it grows while the CPU is bored, the threads are waiting for something else.",
      },
    ],
    tradeoffs: [
      "A longer queue turns fewer people away, but they wait longer, and old requests may be useless by then.",
      "More threads help when they mostly wait. For pure computing they only add swapping.",
      "A fixed pool protects your memory, but one slow kind of task can block all the others.",
    ],
    numbers: [
      "About 1 MB of stack per Java thread by default, so 1,000 threads can take up to 1 GB",
      "Pool of 40, each task 100 ms: at most 400 tasks per second",
      "Threads you need ≈ tasks per second × seconds per task: 200 × 0.1 = 20",
    ],
  },
  refactor: [
    {
      title: "Open a fixed number of counters",
      narrative: "Stop hiring for every customer. Four threads start once and stay for the whole day.",
      insight: "The number of threads now depends on your computer, not on your visitors.",
      code: "pool",
      cut: ["c1", "c2", "more", "cores"],
      add: ["w1", "w2", "w3", "w4", "pool"],
    },
    {
      title: "Put one line in front of them",
      narrative: "Customers join one queue with four places. Whoever is free takes the next one.",
      insight: "The queue separates *how fast work arrives* from *how fast it's done*.",
      code: "queue",
      add: ["in", "line"],
      wire: ["in-line", "line-w1", "line-w2", "line-w3", "line-w4"],
    },
    {
      title: "Decide what happens when it's full",
      narrative: "The queue has a limit, so a big rush gets a clear answer instead of a crash.",
      insight: "Losing a few requests is a bad moment. Losing the whole shop is a bad day.",
      code: "full",
      add: ["line"],
    },
  ],
};
