import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const LINES = ["busy", "wrong", "never"] as const;
type Line = (typeof LINES)[number];

const MAX = 4;

const LINE_LABEL: Record<Line, string> = {
  busy: "busy, busy, then answers",
  wrong: "number doesn't exist",
  never: "busy all evening",
};

function build(config: PatternConfig): SimStep[] {
  const line: Line = readString(config, "line", LINES, "busy");
  const s = new Scene();
  let waited = 0;

  s.uml("you", 0, 0, {
    title: "You",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "status", value: "want to call Riya" }],
    methods: ["call()"],
  });
  s.uml("redialer", 0, 0, {
    title: "Redialer",
    stereotype: "class",
    icon: "reset",
    note: "redials only on busy",
    props: [
      { key: "try", value: `0 / ${MAX}` },
      { key: "last reply", value: "—" },
    ],
    methods: ["redial()"],
  });
  s.uml("timer", 0, 0, {
    title: "WaitTimer",
    stereotype: "class",
    icon: "gauge",
    note: "doubles after each busy",
    props: [
      { key: "next wait", value: "1s" },
      { key: "waited", value: "0s" },
    ],
    methods: ["wait()"],
  });
  s.uml("friend", 0, 0, {
    title: "Friend",
    stereotype: "external",
    icon: "phone",
    props: [{ key: "line", value: LINE_LABEL[line], tone: line === "busy" ? "warning" : "danger" }],
    methods: ["answer()"],
  });
  s.edge("you-redialer", "you", "redialer", { label: "redial(Riya)" });
  s.edge("redialer-friend", "redialer", "friend", { label: "dial" });
  s.edge("redialer-timer", "redialer", "timer", { label: "wait" });

  s.mem("tries", MAX).mem("wait", "1s");
  s.step({
    title: "Set the rules once",
    narrative: `The Redialer gets three simple rules: at most **${MAX} tries**, wait 1s after the first busy tone and **double** it each time, and only redial when the line is *busy*.`,
    insight: "The rules live in one place, so every call you make follows them the same way.",
    code: "policy",
    active: ["redialer", "timer"],
  });

  s.prop("you", "status", "calling…", "accent");
  s.step({
    title: "You ask the Redialer to call Riya",
    narrative: "You don't sit there pressing the button yourself. You hand the job to `redial()` and wait for the result.",
    insight: "You say *what* you want; the Redialer decides *how often* and *how patiently*.",
    code: "call",
    active: ["you", "redialer"],
    packet: { edge: "you-redialer", label: "redial(Riya)" },
    calls: { you: "call()", redialer: "redial()" },
  });

  const dial = (n: number, reply: string, tone: "warning" | "danger" | "success") => {
    s.prop("redialer", "try", `${n} / ${MAX}`, n === MAX ? "danger" : n > 1 ? "warning" : undefined);
    s.prop("redialer", "last reply", reply, tone);
    s.mem("try", n).mem("reply", reply, tone === "success" ? "value" : "error");
    s.step({
      title: `Try ${n}: "${reply}"`,
      narrative: n === 1 ? `The Redialer dials Riya's number and hears: **${reply}**.` : `After the wait, it dials again and hears: **${reply}**.`,
      insight: n === 1 ? "The first try is just a normal call; the rules only matter if it fails." : "Each try is spaced further from the last, so you are not spamming her phone.",
      code: "dial",
      active: ["redialer", "friend"],
      packet: { edge: "redialer-friend", label: reply, tone, reverse: true },
      calls: { redialer: "redial()", friend: "answer()" },
    });
  };

  const wait = (n: number) => {
    const secs = 2 ** (n - 1);
    waited += secs;
    s.prop("timer", "next wait", `${secs * 2}s`).prop("timer", "waited", `${waited}s`, "warning");
    s.mem("wait", `${secs}s`, "new");
    s.step({
      title: n === 1 ? "Busy: wait 1 second" : `Busy again: wait ${secs} seconds`,
      narrative: n === 1 ? "Busy means *not right now*, so the Redialer waits **1s** before trying again." : `The wait **doubles** to ${secs}s. Riya gets more breathing room each time.`,
      insight: n === 1 ? "Waiting gives the other side a chance to finish what it's doing." : "Doubling the wait means a long busy spell costs only a few tries, not hundreds.",
      code: n === 1 ? "wait" : "double",
      active: ["redialer", "timer"],
      packet: { edge: "redialer-timer", label: `wait ${secs}s`, tone: "warning" },
      calls: { timer: "wait()" },
    });
  };

  if (line === "wrong") {
    dial(1, "wrong number", "danger");
    s.step({
      title: "Wrong number: don't redial",
      narrative: "A number that doesn't exist will still not exist in 1s, 2s or 4s. The Redialer stops **immediately**, with no waiting.",
      insight: "Only retry problems that can fix themselves with time. Redialing a wrong number just wastes your evening.",
      code: "wrong",
      active: ["redialer"],
      calls: { redialer: "redial()" },
    });
    s.prop("you", "status", "check the number", "danger");
    s.step({
      title: "You hear back right away",
      narrative: "You get *wrong number, no point redialing* after a single try, so you can go and find the right number.",
      insight: "Switch *Friend's line* to busy-then-answers to see the waiting in action.",
      code: "call-wrong",
      active: ["you", "redialer"],
      packet: { edge: "you-redialer", label: "wrong number", tone: "danger", reverse: true },
      calls: { you: "call()" },
    });
    return s.steps;
  }

  dial(1, "busy", "warning");
  wait(1);
  dial(2, "busy", "warning");
  wait(2);

  if (line === "busy") {
    dial(3, "Hello!", "success");
    s.step({
      title: "Riya picks up",
      narrative: `She answers on try 3. Total time spent waiting: **${waited}s**, and only 3 calls.`,
      insight: "Two patient redials turned a busy line into a real conversation.",
      code: "answer",
      active: ["redialer", "friend"],
      calls: { redialer: "redial()" },
    });
    s.prop("you", "status", "talking to Riya", "success");
    s.step({
      title: "You're connected",
      narrative: "The Redialer hands you the call. You never had to think about the two busy tones.",
      insight: "Switch *Friend's line* to wrong number to see when it should *not* redial.",
      code: "call",
      active: ["you", "redialer"],
      packet: { edge: "you-redialer", label: "Hello!", tone: "success", reverse: true },
      calls: { you: "call()" },
    });
    return s.steps;
  }

  dial(3, "busy", "warning");
  wait(3);
  dial(4, "busy", "danger");
  s.mem("gave up", "true", "error");
  s.prop("you", "status", "send a text instead", "warning");
  s.step({
    title: `${MAX} tries used: give up`,
    narrative: `Still busy after ${MAX} tries and ${waited}s of waiting. The Redialer stops and tells you *gave up*, so you send Riya a text instead.`,
    insight: "A limit on tries means you always get an answer, even if the answer is *not now*.",
    code: "giveup",
    active: ["you", "redialer"],
    packet: { edge: "you-redialer", label: "gave up", tone: "danger", reverse: true },
    calls: { you: "call()", redialer: "redial()" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("you", 0, 0, {
    title: "You",
    stereotype: "god",
    icon: "phone",
    tone: "danger",
    note: "while (true) redial",
    props: [
      { key: "calls", value: "0" },
      { key: "wait", value: "none", tone: "danger" },
    ],
    methods: ["call()"],
  });
  s.uml("friend", 0, 0, {
    title: "Friend",
    stereotype: "external",
    icon: "phone",
    props: [{ key: "missed calls", value: "0" }],
    methods: ["answer()"],
  });
  s.uml("battery", 0, 0, {
    title: "Battery",
    stereotype: "class",
    icon: "zap",
    props: [{ key: "charge", value: "80%" }],
    methods: ["drain()"],
  });
  s.edge("you-friend", "you", "friend", { variant: "chaos", label: "redial now!" });
  s.edge("you-battery", "you", "battery", { variant: "chaos" });

  s.mem("loop", "while (true)", "error");
  s.step({
    title: "Redial until she answers",
    narrative: "`while (true)`: no limit on tries, no waiting between them, and no check of *why* the call failed.",
    insight: "It looks determined. It's really just stubborn.",
    code: "loop",
    active: ["you"],
    calls: { you: "call()" },
  });
  s.prop("you", "calls", "50", "danger");
  s.prop("friend", "missed calls", "50", "danger");
  s.step({
    title: "Busy → redial instantly",
    narrative: "The line is busy, so you hit redial straight away. And again. 50 calls in a minute.",
    insight: "Retrying with no wait piles more work on someone who is already busy.",
    code: "redial",
    active: ["you", "friend"],
    packet: { edge: "you-friend", label: "ring ×50", tone: "danger" },
    calls: { friend: "answer()" },
  });
  s.prop("friend", "missed calls", "500 · phone frozen", "danger");
  s.step({
    title: "Her phone can't keep up",
    narrative: "Riya's phone is flooded with **500 missed calls**. She can't even end her other call to pick up yours.",
    insight: "Instant retries can keep the other side busy *longer*, the opposite of what you want.",
    code: "redial",
    active: ["friend"],
    packet: { edge: "you-friend", label: "ring ×500", tone: "danger" },
  });
  s.prop("you", "calls", "∞ (wrong number)", "danger");
  s.step({
    title: "A wrong number loops forever",
    narrative: "Next you dial a number that doesn't exist. The loop doesn't check the reply, so it redials it forever.",
    insight: "Some failures never fix themselves; retrying them is pure waste.",
    code: "no-check",
    active: ["you", "friend"],
    packet: { edge: "you-friend", label: "wrong number ×∞", tone: "danger", reverse: true },
  });
  s.prop("battery", "charge", "0% · dead", "danger");
  s.mem("battery", "0%", "error");
  s.step({
    title: "Battery dead",
    narrative: "Your phone dies mid-loop. Now you can't call *anyone*, not even when Riya is free.",
    insight: "Unlimited, instant retries burn your own resources too. Limit them and wait between them.",
    code: "drained",
    active: ["you", "battery"],
    packet: { edge: "you-battery", label: "drain", tone: "danger" },
    calls: { battery: "drain()" },
  });
  return s.steps;
}

export const retry: PatternDefinition = {
  id: "retry",
  name: "Retry with Backoff",
  category: "distributed",
  tagline: "Redial a busy friend, patiently",
  intent:
    "When something fails for a reason that may pass (a busy line), try again a few times, waiting longer after each failure. Don't retry failures that will never pass, and give up after a fixed number of tries.",
  defaultConfig: { line: "busy" },
  controls: [
    {
      type: "select",
      key: "line",
      label: "Friend's line",
      options: [
        { value: "busy", label: "Busy twice, then answers", icon: "phone" },
        { value: "wrong", label: "Wrong number", icon: "lock" },
        { value: "never", label: "Never answers", icon: "unplug" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 30], [45, 30], [85, 15], [85, 50]],
    edges: [[0, 1], [1, 2], [1, 3]],
  },
  snippets: () => import("./snippets/retry"),
  anti: {
    title: "Redial instantly, forever",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "The failure is usually **temporary**: a busy line, a website that's briefly overloaded, a flaky Wi-Fi moment.",
      "Trying again is harmless: asking twice doesn't do the thing twice.",
      "Many people may retry at once (like an app reconnecting after an outage), so growing waits keep them from all hammering together.",
    ],
    avoidWhen: [
      "The failure is **permanent** (wrong number, wrong password): retrying only wastes time. Stop at once.",
      "Repeating the action has a side effect, like placing an order twice, and you can't detect duplicates.",
      "The other side is down for a long time: give up quickly and try something else instead of waiting forever.",
    ],
    related: [
      { id: "circuitBreaker", note: "Retry handles short blips; a circuit breaker stops calling altogether once the other side is clearly down." },
      { id: "outbox", note: "The outbox's mailman keeps retrying an email until it goes out, so retries pair naturally with it." },
      { id: "decorator", note: "A retry is often wrapped around a call like a decorator, without changing the call itself." },
    ],
  },
  interview: {
    pitch:
      "Some failures go away by themselves, like a busy phone line. So I **try again a few times and wait longer each time**: 1 s, 2 s, 4 s. That's **exponential backoff**. I stop after a fixed number of tries, and I never retry errors that can't change, like a wrong number. In real systems I also add **jitter**, a small random wait, so that clients don't all retry at the same moment.",
    followUps: [
      {
        level: "beginner",
        q: "Why wait longer each time?",
        a: "If the line is still busy after 1 second, it probably needs more time. Longer waits give the other side a chance to recover. Calling 50 times a minute only makes it worse.",
      },
      {
        level: "beginner",
        q: "Which failures should you not retry?",
        a: "Those that will give the same answer again: a wrong number, a wrong password, a page that doesn't exist. Stop at once and tell the user.",
      },
      {
        level: "experienced",
        q: "What is jitter, and why does it matter?",
        a: "**Jitter** adds a random part to the wait. Say a server restarts and 10,000 phones lose their connection together. Without jitter they all come back after exactly 1 s, then 2 s, and knock it down again. With random waits, they spread out.",
      },
      {
        level: "experienced",
        q: "Is it safe to retry a payment?",
        a: "Only if the payment is **idempotent**, meaning that doing it twice has the same effect as doing it once. A lost reply doesn't mean the payment failed. Send the same **idempotency key** with each try, so the server can see it's a repeat.",
      },
      {
        level: "senior",
        q: "Three services call each other, and each one tries 3 times. What happens when the last one fails?",
        a: "The tries **multiply**: 3 × 3 × 3 = 27 calls to a service that's already in trouble. This is a **retry storm**. Retry in **one layer** only, usually the one closest to the failure or the one at the edge. Also use a **retry budget**: for example, retries may be at most 10% of all calls.",
      },
      {
        level: "senior",
        q: "How do timeouts and retries fit together?",
        a: "Start from how long the **user** will wait, say 3 seconds. All tries and waits must fit in that. Pass the remaining time (a **deadline**) to the next service, so it doesn't work on an answer nobody is waiting for. A timeout that's too short turns slow calls into extra load.",
      },
    ],
    tradeoffs: [
      "More tries mean more success, but also more waiting and more load on a weak service.",
      "Retrying is only safe if repeating the action does no harm.",
      "Hidden retries can cover up a real problem, so count them and set an alert.",
    ],
    numbers: [
      "Waits of 1 s, 2 s, 4 s add up to 7 s for 4 tries",
      "3 layers × 3 tries each = up to 27 calls",
      "3–5 tries is a common limit",
    ],
  },
  refactor: [
    {
      title: "Hand redialing to a `Redialer`",
      narrative: "Instead of pressing redial yourself in a loop, you call `redial()` once. The Redialer owns the loop and stops after 4 tries.",
      insight: "A limit on tries means the loop always ends.",
      code: "policy",
      cut: ["you-friend"],
      add: ["redialer"],
      wire: ["you-redialer", "redialer-friend"],
    },
    {
      title: "Wait, and double the wait",
      narrative: "Between tries the Redialer waits 1s, then 2s, then 4s. Your battery no longer drains from non-stop calling.",
      insight: "Growing waits give the other side time to free up.",
      code: "double",
      cut: ["battery"],
      add: ["timer"],
      wire: ["redialer-timer"],
    },
    {
      title: "Only redial on busy",
      narrative: "If the reply is *wrong number*, the Redialer stops right away instead of looping forever.",
      insight: "Check *why* something failed before trying again.",
      code: "wrong",
      add: ["friend"],
    },
    {
      title: "Tell the caller when it gives up",
      narrative: "After 4 busy tries you hear *gave up*, so you can text instead of waiting all night.",
      insight: "Giving up clearly is better than hanging forever.",
      code: "giveup",
      add: ["you"],
    },
  ],
};
