import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const FAULTS = ["slow", "errors"] as const;
type Fault = (typeof FAULTS)[number];

/** What each fault looks like in the three signals. */
const STORY = {
  slow: {
    symptom: "Checkout gets slow",
    seen: "Shoppers wait and wait. Nothing has crashed, and every server says it's *up*. But the slowest checkouts now take **3 seconds**.",
    why: "\"Is the server running?\" is the wrong question. Ask \"are the users fine?\"",
    metric: ["slowest 5%", "3.0 s"],
    alert: "Checkout is slow for 1 in 10 shoppers",
    what: "The graph shows checkout time jumping at **19:05**. Traffic is normal and errors are normal. Only the *time* went up.",
    changed: "First question: what changed just before? A new version went out at 19:00.",
    where: "The trace of one slow checkout, **t-90f**, lists every stop: shop **20 ms**, payment **60 ms**, stock database **2,900 ms**.",
    label: "2,900 ms here",
    culprit: "stock",
    log: "slow query: no index on stock(product_id)",
    logShort: "no index!",
    because: "The new version, out since 19:00, asks the database something it has no index for.",
    fix: "They go back to the old version in two minutes, and add the index the next day.",
  },
  errors: {
    symptom: "Some payments fail",
    seen: "One checkout in ten ends with *Something went wrong*. The other nine work, so nobody in the office notices.",
    why: "A part that fails *sometimes* is harder to see than one that is completely down.",
    metric: ["errors", "10%"],
    alert: "1 in 10 checkouts fails",
    what: "The graph shows errors jumping at **19:05**, from almost none to 10%. Speed and traffic look normal.",
    changed: "First question: what changed just before? Nothing of ours did, so the cause may be a service we call.",
    where: "The trace of one failed checkout, **t-90f**, lists every stop: shop **ok**, stock **ok**, payment **failed after 5 s**.",
    label: "failed here",
    culprit: "pay",
    log: "card company B: connection timed out",
    logShort: "company B timed out",
    because: "The failed payments all went to **card company B**, which has a problem of its own.",
    fix: "They send all payments through company A until B is healthy again.",
  },
} as const;

function services(s: Scene) {
  s.infra("users", 0, 0, { caption: "clients", title: "Shoppers", icon: "users", props: [{ key: "mood", value: "fine" }] });
  s.infra("shop", 0, 0, { caption: "service", title: "Checkout", icon: "cart", status: "up", props: [], load: 0.3 });
  s.infra("pay", 0, 0, { caption: "service", title: "Payment", icon: "card", status: "up", props: [], load: 0.2 });
  s.infra("stock", 0, 0, { caption: "database", title: "Stock", icon: "database", status: "up", props: [], load: 0.2 });
  s.edge("users-shop", "users", "shop");
  s.edge("shop-pay", "shop", "pay");
  s.edge("shop-stock", "shop", "stock");
}

function build(config: PatternConfig): SimStep[] {
  const fault: Fault = readString(config, "fault", FAULTS, "slow");
  const story = STORY[fault];
  const noisy = readBool(config, "noisy");
  const sampling = readBool(config, "sampling");
  const s = new Scene();
  services(s);
  s.infra("metrics", 0, 0, { caption: "numbers over time", title: "Metrics", icon: "chart", status: "up", props: [{ key: "tells you", value: "something's wrong" }] });
  s.infra("traces", 0, 0, { caption: "the path of a request", title: "Traces", icon: "workflow", status: "up", props: [{ key: "tells you", value: "where it is" }] });
  s.infra("logs", 0, 0, { caption: "lines of text", title: "Logs", icon: "code", status: "up", props: [{ key: "tells you", value: "why it happened" }] });
  s.infra("oncall", 0, 0, { caption: "phone", title: "Person on call", icon: "bell", props: [{ key: "alerts", value: "0" }] });
  s.edge("shop-metrics", "shop", "metrics");
  s.edge("shop-traces", "shop", "traces");
  s.edge("shop-logs", "shop", "logs");
  s.edge("metrics-oncall", "metrics", "oncall", { label: "alert" });

  s.metric("checkouts", "120 / s", { tone: "success", bar: 0.4 })
    .metric("errors", "0.1%", { tone: "success", bar: 0.01 })
    .metric("slowest 5%", "0.2 s", { tone: "success", bar: 0.07 });
  s.step({
    title: "Three ways to see inside",
    narrative: "**Metrics** are numbers over time. **Traces** follow one request through every service. **Logs** are lines of text that say what happened.",
    insight: "Metrics tell you *that* something is wrong, traces tell you *where*, and logs tell you *why*.",
    code: "signals",
    active: ["metrics", "traces", "logs"],
  });

  s.mem("trace id", "t-81c (on every signal)", "new");
  s.step({
    title: "Every request gets an id",
    narrative: "A shopper pays. The checkout service gives the request an id, **t-81c**, and passes it on to each service it calls. All signals carry it.",
    insight: "With one id you can jump from a slow trace straight to the right log lines, out of millions.",
    code: "emit",
    active: ["users", "shop", "pay", "stock"],
    packet: { edge: "users-shop", label: "pay" },
    traffic: [
      { edge: "shop-pay", label: "t-81c", delay: 0.4 },
      { edge: "shop-stock", label: "t-81c", delay: 0.5 },
      { edge: "shop-metrics", label: "+1", tone: "success", delay: 0.8 },
      { edge: "shop-traces", label: "t-81c", tone: "success", delay: 0.85 },
      { edge: "shop-logs", label: "t-81c", tone: "success", delay: 0.9 },
    ],
  });

  s.mem("our promise", "99.9% of checkouts work, under 1 s", "ref");
  s.step({
    title: "Watch a few numbers that matter",
    narrative: "Four are enough to start: how much **traffic**, how many **errors**, how **slow**, and how **full** the machines are.",
    insight: "Don't use the average time. If 95 people wait 0.1 s and 5 wait 10 s, the average looks fine. Look at the **slowest 5%** (p95).",
    code: "metric",
    active: ["metrics"],
  });

  if (noisy) {
    s.prop("oncall", "alerts", "40 last night", "danger");
    s.metric("alerts per night", "40", { tone: "danger", bar: 1 });
    s.step({
      title: "An alert for everything",
      narrative: "Someone adds alerts for every busy CPU and every restart. The phone rings **40 times a night**, and almost none of it hurts a user.",
      insight: "People stop looking after a few nights. The one alert that matters gets lost. This is **alert fatigue**.",
      code: "noisy",
      active: ["metrics", "oncall"],
      packet: { edge: "metrics-oncall", label: "CPU 81%", tone: "danger" },
      traffic: ["CPU 83%", "restart", "disk 70%"].map((label, i) => ({ edge: "metrics-oncall", label, tone: "danger" as const, delay: (i + 1) * 0.22 })),
    });
    s.prop("oncall", "alerts", "0");
    s.metric("alerts per night", "0", { tone: "success", bar: 0 });
  }

  s.prop("users", "mood", "angry", "danger");
  s.patchInfra(story.culprit, { status: "busy", load: 0.95 });
  s.metric(story.metric[0], story.metric[1], { tone: "danger", bar: 1 });
  s.step({
    title: `Friday, 19:05: ${story.symptom.toLowerCase()}`,
    narrative: story.seen,
    insight: story.why,
    // The listing shows the slow database, so the other fault points at the line that records any request.
    code: fault === "slow" ? "fault" : "emit",
    active: ["users", "shop"],
    packet: { edge: "users-shop", label: fault === "slow" ? "3 s wait" : "error", tone: "danger", reverse: true },
  });

  s.prop("oncall", "alerts", "1", "warning");
  s.mem("alert", story.alert, "error");
  s.step({
    title: "One alert, because users are hurt",
    narrative: `After five bad minutes the phone rings: **${story.alert}**. The message has a link to the graph and to a page that says what to try first.`,
    insight: "Alert on what **users feel**, and only when a person must do something now.",
    code: "alert",
    active: ["metrics", "oncall"],
    packet: { edge: "metrics-oncall", label: "wake up!", tone: "warning" },
  });

  s.prop("metrics", "since", "19:05", "accent");
  s.step({
    title: "Metrics: what and since when",
    narrative: story.what,
    insight: story.changed,
    code: "what",
    active: ["metrics"],
  });

  s.prop("traces", "t-90f", fault === "slow" ? "stock: 2,900 of 2,980 ms" : "payment: failed", "danger");
  s.step({
    title: "Traces: where",
    narrative: story.where,
    insight: "Without a trace, every team says \"it's not us\". The trace shows it in one picture.",
    code: "trace",
    active: ["shop", "traces", story.culprit],
    packet: { edge: `shop-${story.culprit}`, label: story.label, tone: "danger" },
  });

  if (sampling) {
    s.metric("traces kept", "1%, plus all bad ones", { tone: "success", bar: 0.05 });
    s.step({
      title: "You don't keep every trace",
      narrative: "Storing the path of every request costs a lot. So the system keeps **1 in 100** normal ones, but **all** that were slow or failed.",
      insight: "To know which ones were bad, you must wait until the request is over. That's called **tail sampling**.",
      code: "sample",
      active: ["shop", "traces"],
      packet: { edge: "shop-traces", label: "bad: keep", tone: "success" },
    });
  }

  s.prop("logs", "t-90f", story.logShort, "danger");
  s.mem("log line", story.log, "error");
  s.step({
    title: "Logs: why",
    narrative: `They search the logs for that one trace id and find it: \`${story.log}\`. ${story.because}`,
    insight: "Write logs as fields (`service`, `trace`, `msg`), not as free text. Then a machine can search them.",
    code: "logs",
    active: ["logs", story.culprit],
  });

  s.prop("users", "mood", "fine", "success").prop("oncall", "alerts", "0", "success");
  s.patchInfra(story.culprit, { status: "up", load: 0.2 });
  s.metric("errors", "0.1%", { tone: "success", bar: 0.01 }).metric("slowest 5%", "0.2 s", { tone: "success", bar: 0.07 });
  s.mem("alert", "closed after 11 minutes", "new");
  s.step({
    title: "Fixed in 11 minutes",
    narrative: `${story.fix} The graph goes back to normal, so they know it worked.`,
    insight: "Stop the pain first, look for the deeper cause later. Then write down what happened, without blaming anyone.",
    code: "fix",
    active: ["users", "shop"],
    packet: { edge: "users-shop", label: "paid ✓", tone: "success", reverse: true },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  services(s);
  s.infra("dev", 0, 0, { caption: "developer", title: "Somebody", icon: "phone", props: [{ key: "knows", value: "nothing" }] });
  s.edge("users-dev-x", "users", "dev", { variant: "chaos", label: "angry posts" });
  s.edge("dev-shop-x", "dev", "shop", { variant: "chaos" });
  s.metric("noticed after", "—");
  s.step({
    title: "It works, we think",
    narrative: "The shop is online and nobody has complained. There are no graphs and no alerts.",
    insight: "\"No complaints\" is not the same as \"no problems\". Most people just leave.",
    code: "blind",
    active: ["shop"],
  });
  s.prop("users", "mood", "angry", "danger");
  s.patchInfra("stock", { status: "busy", load: 0.95 });
  s.metric("noticed after", "55 min", { tone: "danger", bar: 0.6 });
  s.step({
    title: "The users tell you first",
    narrative: "On Friday evening checkout gets slow. The team finds out **55 minutes later**, from angry posts.",
    insight: "Your customers should never be your alarm system.",
    code: "users",
    active: ["users", "dev"],
    packet: { edge: "users-dev-x", label: "can't pay!", tone: "danger" },
  });
  s.prop("dev", "reads", "12 log files by hand", "danger");
  s.mem("log line", "\"error happened\"", "error");
  s.step({
    title: "Search server after server",
    narrative: "Somebody logs in to 12 servers and reads the log files by hand. The lines say things like `error happened`. **Which** order? **Which** service?",
    insight: "Logs without an id can't be put together. Each file tells a small piece of the story.",
    code: "grep",
    active: ["dev", "shop"],
    packet: { edge: "dev-shop-x", label: "error happened", tone: "danger", reverse: true },
  });
  s.prop("dev", "tries", "restart everything", "danger");
  s.metric("noticed after", "55 min", { tone: "danger", bar: 0.6 }).metric("slow for", "3 hours", { tone: "danger", bar: 1 });
  s.mem("cause", "still unknown", "error");
  s.step({
    title: "Restart and hope",
    narrative: "They restart everything, and it gets better, because the evening rush is over. **Nobody knows** what it was.",
    insight: "The cause is still there. It will be back next Friday.",
    code: "hope",
    active: ["dev", "shop"],
    packet: { edge: "dev-shop-x", label: "restart", tone: "danger" },
  });
  return s.steps;
}

export const monitoring: PatternDefinition = {
  id: "monitoring",
  name: "Monitoring: Metrics, Logs & Traces",
  category: "reliability",
  tagline: "Know it's broken before your users tell you",
  intent: "Let every service send numbers, request paths and log lines, all with the same request id. Then you can see that something is wrong, where it is, and why, in minutes.",
  controls: [
    {
      type: "select",
      key: "fault",
      label: "What breaks",
      options: [
        { value: "slow", label: "Slow database", icon: "timer" },
        { value: "errors", label: "Failing payments", icon: "card" },
      ],
    },
    { type: "toggle", key: "noisy", label: "Alert on everything", icon: "bell" },
    { type: "toggle", key: "sampling", label: "Save on storage", icon: "disk" },
  ],
  defaultConfig: { fault: "slow", noisy: false, sampling: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 50], [34, 50], [64, 10], [64, 30], [64, 52], [64, 72], [64, 92], [93, 52]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [4, 7]],
  },
  snippets: () => import("./snippets/monitoring"),
  anti: { title: "Wait until somebody complains", build: buildAnti },
  guide: {
    useWhen: [
      "Real users depend on the system. Start with three things: errors, speed, and one alert.",
      "A request goes through more than one service, so no single log file has the full story.",
      "You release often and want to see in minutes if the new version made things worse.",
    ],
    avoidWhen: [
      "Don't alert on things nobody must act on. Put them on a dashboard instead.",
      "Don't log passwords, card numbers or personal data. Logs are read by many people and kept for a long time.",
      "Don't put a user id or order id into a metric's labels. Each new value makes a new series, and the bill explodes.",
    ],
    related: [
      { id: "microservices", note: "The more services you have, the more you need traces to see where a request went." },
      { id: "rollingUpdate", note: "Watch errors and speed during a release, and go back if they get worse." },
      { id: "hpa", note: "Uses the same metrics to add or remove copies by itself." },
      { id: "circuitBreaker", note: "Reacts to errors in the code within seconds, long before a person could." },
    ],
  },
  interview: {
    pitch:
      "I want to know about a problem before the users tell me. Each service sends three signals: **metrics** (numbers over time), **traces** (the path of one request) and **logs** (what happened), all with the same **trace id**. I alert on what users feel, such as errors and slow answers, not on a busy CPU. Then metrics say *what* and *since when*, a trace says *where*, and the logs say *why*.",
    followUps: [
      {
        level: "beginner",
        q: "What's the difference between metrics, logs and traces?",
        a: "**Metrics** are cheap numbers, like *errors per minute*. Good for graphs and alerts. **Logs** are detailed lines about single events. **Traces** show one request's trip through all services, with the time spent in each.",
      },
      {
        level: "beginner",
        q: "What does p95 mean?",
        a: "95 out of 100 requests are faster than this number, and 5 are slower. It shows what your unlucky users see. The average hides them.",
      },
      {
        level: "experienced",
        q: "What should you measure first?",
        a: "The four **golden signals**: traffic, errors, latency, and how full the system is. For each service, the first three are enough to start. Measure at the edge too, because that's closest to what the user sees.",
      },
      {
        level: "experienced",
        q: "How does the trace id get from one service to the next?",
        a: "In a request header. The common standard is `traceparent`, and **OpenTelemetry** libraries add and read it for you. With a queue, put the id into the message, or the trail ends there.",
      },
      {
        level: "experienced",
        q: "Why is a user id bad as a metric label?",
        a: "Every different value creates a new time series. A million users means a million series, and the metrics store runs out of memory. This is called **high cardinality**. Put user ids into logs and traces.",
      },
      {
        level: "senior",
        q: "What are SLI, SLO and error budget?",
        a: "The **SLI** is what you measure, like *share of checkouts that work*. The **SLO** is the goal, like 99.9% over 30 days. The **error budget** is what's left: 0.1%. While there is budget, ship fast. When it's used up, work on stability first.",
      },
      {
        level: "senior",
        q: "How do you set alerts that people trust?",
        a: "Alert on **how fast the error budget burns**. Burning it 14 times too fast over an hour: wake someone up. Burning it slowly over days: make a ticket. Check a short window too, so the alert stops soon after the fix. And look at every alert afterwards: if nobody had to act, change it or delete it.",
      },
      {
        level: "senior",
        q: "The monitoring bill is bigger than the server bill. What do you do?",
        a: "Find out what is stored but never read. Drop unused metrics and labels, keep detailed logs for days and not months, and move old ones to cheap storage. Sample traces, but keep every slow and failed one. Give each team its own number, so they see what they cost.",
      },
    ],
    tradeoffs: [
      "More signals mean faster answers, but storage and network cost real money.",
      "Sensitive alerts catch more, but also wake people for nothing.",
      "Keeping all traces shows everything; keeping a few is cheap but can miss rare cases.",
    ],
    numbers: [
      "99.9% in 30 days = about 43 minutes of downtime. 99.99% = about 4 minutes",
      "Common choice: measure every 15–60 s, keep detailed logs 7–30 days",
      "Keep about 1% of normal traces, and 100% of slow or failed ones",
    ],
  },
  refactor: [
    {
      title: "Measure what users feel",
      narrative: "The checkout service counts requests, errors and time. The metrics store keeps the numbers, so there's a graph.",
      insight: "Start here. Three numbers per service already answer most questions.",
      code: "metric",
      add: ["metrics", "users", "shop"],
      wire: ["shop-metrics"],
    },
    {
      title: "Let the system call you",
      narrative: "One alert: *checkout is slow or fails for five minutes*. It goes to the person on call, not to everyone.",
      insight: "You hear it from the graph in minutes, not from an angry post an hour later.",
      code: "alert",
      cut: ["dev"],
      add: ["oncall"],
      wire: ["metrics-oncall"],
    },
    {
      title: "Follow one request",
      narrative: "Each request gets an id that travels through all services. The trace shows how long each stop took.",
      insight: "Nobody has to guess which service is the slow one.",
      code: "trace",
      add: ["traces", "pay", "stock"],
      wire: ["shop-traces"],
    },
    {
      title: "Put all logs in one place",
      narrative: "Every line has fields and the same trace id. One search replaces 12 logins.",
      insight: "From alert to cause in three clicks: graph, trace, log line.",
      code: "logs",
      add: ["logs"],
      wire: ["shop-logs"],
    },
  ],
};
