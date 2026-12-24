import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

const EVENTS = ["errors", "spike", "nodata"] as const;
type Event = (typeof EVENTS)[number];
type Move = { edge: string; label: string; tone?: Tone; delay?: number; reverse?: boolean };

const SOURCES = ["prom", "loki", "tempo"] as const;

/** The dashboard asks its sources (against the arrow), and the answers come back along it. */
const ASK: { packet: Move; traffic: Move[] } = {
  packet: { edge: "prom-board", label: "numbers?", reverse: true },
  traffic: [
    { edge: "loki-board", label: "log lines?", reverse: true, delay: 0.12 },
    { edge: "tempo-board", label: "traces?", reverse: true, delay: 0.24 },
    ...SOURCES.map((id, i) => ({ edge: `${id}-board`, label: "here ✓", tone: "success" as const, delay: 0.65 + i * 0.12 })),
  ],
};

function build(config: PatternConfig): SimStep[] {
  const event: Event = readString(config, "event", EVENTS, "errors");
  const noWait = readBool(config, "noWait");
  const s = new Scene();
  s.infra("shop", 0, 0, { caption: "service", title: "Checkout", icon: "cart", status: "up", load: 0.45, props: [{ key: "version", value: "v7" }] });
  s.infra("prom", 0, 0, { caption: "numbers", title: "Prometheus", icon: "chart", status: "up", props: [{ key: "tells you", value: "how many" }] });
  s.infra("loki", 0, 0, { caption: "log lines", title: "Loki", icon: "doc", status: "up", props: [{ key: "tells you", value: "what happened" }] });
  s.infra("tempo", 0, 0, { caption: "traces", title: "Tempo", icon: "workflow", status: "up", props: [{ key: "tells you", value: "where" }] });
  s.infra("board", 0, 0, { caption: "grafana dashboard", title: "Shop", icon: "dashboard", props: [] });
  for (const id of SOURCES) {
    s.edge(`shop-${id}`, "shop", id);
    s.edge(`${id}-board`, id, "board");
  }

  /** The four dials, on the dashboard box and as tiles. */
  const dials = (traffic: string, errors: string, slowest: string, tone: Tone = "success") => {
    s.prop("board", "traffic", traffic, traffic === "no data" ? "danger" : "neutral")
      .prop("board", "errors", errors, tone)
      .prop("board", "p95", slowest, slowest === "no data" ? "danger" : "neutral")
      .prop("board", "cpu", traffic === "no data" ? "no data" : "45%", traffic === "no data" ? "danger" : "neutral");
    s.metric("traffic", traffic).metric("errors", errors, { tone }).metric("p95", slowest);
  };
  dials("40 / s", "0.2%", "0.3 s");
  s.step({
    title: "A few dials, like in a car",
    narrative: "In a car you look at speed, fuel and one red lamp, not at 500 parts. A good **dashboard** starts with four dials: **traffic**, **errors**, **speed**, and how **full** the machines are.",
    insight: "These four are called the **golden signals**. If all four look normal, your users are most likely fine.",
    code: "board",
    active: ["board"],
  });

  s.mem("saved in Grafana", "only the questions, not the numbers", "ref");
  s.step({
    title: "Grafana asks, others know",
    narrative: "Grafana keeps no numbers itself. Each graph, called a **panel**, asks a **data source**: Prometheus for numbers, Loki for log lines, Tempo for traces.",
    insight: "One screen on top of three systems. You don't have to learn three tools at 3 a.m.",
    code: "sources",
    active: [...SOURCES, "board"],
    ...ASK,
  });

  s.prop("board", "$service", "checkout", "accent");
  s.mem("$service", "checkout", "new");
  s.step({
    title: "One dashboard for every service",
    narrative: "At the top there's a list: checkout, payment, search. It's a **variable**, `$service`. Pick another name, and all panels ask again with that name.",
    insight: "One good dashboard instead of 30 copies. Keep it as a file in git, and every change gets a review.",
    code: "variable",
    active: ["prom", "board"],
    packet: { edge: "prom-board", label: "checkout?", reverse: true },
    traffic: [{ edge: "prom-board", label: "4 graphs", tone: "success", delay: 0.65 }],
  });

  s.infra("rule", 0, 0, { caption: "checks every minute", title: "Alert rule", icon: "bell", props: [{ key: "if errors", value: "> 1%" }, { key: "for", value: noWait ? "0 min" : "5 min", tone: noWait ? "danger" : "accent" }, { key: "state", value: "Normal", tone: "success" }] });
  s.infra("oncall", 0, 0, { caption: "phone", title: "Person on call", icon: "phone", props: [{ key: "messages", value: "0" }] });
  s.edge("prom-rule", "prom", "rule");
  s.edge("rule-oncall", "rule", "oncall");
  s.edge("board-oncall", "board", "oncall", { label: "looks at" });
  s.mem("rule", noWait ? "errors > 1%, at once" : "errors > 1% for 5 min", noWait ? "error" : "ref");
  s.step({
    title: "A rule looks when nobody does",
    narrative: `Nobody can watch a screen all day. So an **alert rule** asks the same question every minute: are more than **1%** of the checkouts failing${noWait ? "? It rings **at once**." : ", for **5 minutes**?"}`,
    insight: "Alert on what **users feel**: errors and waiting. A busy CPU that hurts nobody can wait until morning.",
    code: "rule",
    active: ["prom", "rule"],
    packet: { edge: "prom-rule", label: "errors 0.2%", tone: "success" },
  });

  if (noWait) {
    s.prop("oncall", "messages", "4 tonight", "danger").prop("rule", "state", "on, off, on, off", "danger");
    s.metric("wake-ups", "4", { tone: "danger" });
    s.step({
      title: "Every hiccup rings the phone",
      narrative: "At night the errors jump over 1% for some seconds, twice. The phone rings: *broken*, *fixed*, *broken*, *fixed*. **Four messages**, and nothing to do.",
      insight: "This is called **flapping**. After a week of it, people stop reading the messages.",
      code: "noisy",
      active: ["rule", "oncall"],
      packet: { edge: "rule-oncall", label: "broken!", tone: "danger" },
      traffic: [
        { edge: "rule-oncall", label: "fixed", tone: "success", delay: 0.25 },
        { edge: "rule-oncall", label: "broken!", tone: "danger", delay: 0.5 },
        { edge: "rule-oncall", label: "fixed", tone: "success", delay: 0.75 },
      ],
    });
    s.prop("rule", "for", "5 min", "success").prop("rule", "state", "Normal", "success").prop("oncall", "messages", "0");
    s.metric("wake-ups", "0", { tone: "success" });
    s.mem("rule", "errors > 1% for 5 min", "new");
  }

  if (event === "nodata") {
    s.patchInfra("prom", { status: "down" });
    dials("no data", "no data", "no data", "danger");
    s.prop("rule", "state", "Pending", "warning");
    s.step({
      title: "The graphs go empty",
      narrative: "At 19:05 all four panels say **No data**. Is the shop down? Or can nobody *measure* it any more? The rule asks, and gets **nothing** back.",
      insight: "No numbers doesn't mean no errors. An empty graph is the most dangerous one, because it looks so quiet.",
      code: "nodata",
      active: ["prom", "board", "rule"],
      packet: { edge: "prom-rule", label: "(nothing)", tone: "danger" },
      traffic: [{ edge: "prom-board", label: "(nothing)", tone: "danger", delay: 0.3 }],
    });
    s.prop("rule", "state", "No Data", "danger").prop("oncall", "messages", "1", "warning");
    s.mem("message", "no data for: Checkout has errors", "error");
    s.step({
      title: "Silence is an alert too",
      narrative: "After 5 minutes without an answer, Grafana sends a **different** message: *no data*. It doesn't say \"the shop is broken\", it says \"I can't see the shop\".",
      insight: "You choose what an empty answer means for each rule: its own alert (the default), a normal alert, or nothing.",
      code: "nodata",
      active: ["rule", "oncall"],
      packet: { edge: "rule-oncall", label: "no data", tone: "warning" },
    });
    s.patchInfra("prom", { status: "up" });
    dials("40 / s", "0.2%", "0.3 s");
    s.prop("rule", "state", "Normal", "success").prop("oncall", "messages", "0");
    s.mem("message", "resolved: numbers are back", "new");
    s.step({
      title: "The shop was fine, Prometheus wasn't",
      narrative: "The person opens the shop: it works. Prometheus had a full disk. They clean it up, and the numbers come back, with a **hole** in the graph.",
      insight: "The watcher can fail as well. Someone must watch it: a second Prometheus, or a check from outside.",
      code: "fixed",
      active: ["prom", "board", "oncall"],
      packet: { edge: "prom-board", label: "numbers again", tone: "success" },
      traffic: [{ edge: "prom-rule", label: "errors 0.2%", tone: "success", delay: 0.3 }],
    });
    return s.steps;
  }

  s.patchInfra("shop", { status: "busy" });
  dials("40 / s", "12%", "0.3 s", "danger");
  s.prop("rule", "state", "Pending, 1 of 5", "warning");
  s.step({
    title: "19:05: errors jump to 12%",
    narrative: "Suddenly 12 of 100 checkouts fail. The rule sees it and goes from *Normal* to **Pending**. It starts to count the minutes, and nobody is called yet.",
    insight: "Many problems go away by themselves in a minute. Waiting a little saves a lot of sleep.",
    code: "pending",
    active: ["shop", "prom", "rule"],
    packet: { edge: "shop-prom", label: "errors ↑", tone: "danger" },
    traffic: [{ edge: "prom-rule", label: "errors 12%", tone: "danger", delay: 0.5 }],
  });

  if (event === "spike") {
    s.patchInfra("shop", { status: "up" });
    dials("40 / s", "0.2%", "0.3 s");
    s.prop("rule", "state", "Normal", "success");
    s.step({
      title: "One minute later it's gone",
      narrative: "A pod had restarted. At 19:06 the errors are back at 0.2%, so the rule goes from *Pending* to **Normal**. The phone **never rang**.",
      insight: "That's the job of the waiting time. The opposite also exists: *keep firing for*, so an alert doesn't end too early.",
      code: "spike",
      active: ["prom", "rule"],
      packet: { edge: "prom-rule", label: "errors 0.2%", tone: "success" },
    });
    s.mem("for later", "a small peak at 19:05", "value");
    s.step({
      title: "The graph still shows it",
      narrative: "The next morning somebody sees a small peak in the errors panel, at 19:05. They look at it with a coffee, not at night.",
      insight: "Phone for \"act now\", dashboard for \"good to know\". Most things belong on the dashboard.",
      code: "board",
      active: ["board", "oncall"],
      packet: { edge: "board-oncall", label: "a small peak" },
    });
    return s.steps;
  }

  s.prop("rule", "state", "Firing", "danger").prop("oncall", "messages", "1", "warning");
  s.metric("wake-ups", "1", { tone: "warning" });
  s.mem("message", "checkout: 12% errors since 19:05", "error").mem("runbook", "what to check first, step by step", "ref");
  s.step({
    title: "19:10: the phone rings, once",
    narrative: "Five bad minutes in a row, so the rule **fires**. The message says what is wrong, since when, and has two links: the dashboard, and a **runbook** with the first steps.",
    insight: "At night nobody thinks well. A page with \"try this first\" is worth more than ten graphs.",
    code: "fire",
    active: ["rule", "oncall"],
    packet: { edge: "rule-oncall", label: "12% errors", tone: "danger" },
  });

  s.step({
    title: "One look at the dashboard",
    narrative: "Errors went up at **19:05**. Traffic is normal, speed is normal, CPU is normal. And only for `checkout`: with `payment` picked, the graphs look fine.",
    insight: "The normal dials help too. Now nobody has to ask \"are we just too busy?\"",
    code: "look",
    active: ["board", "oncall"],
    packet: { edge: "board-oncall", label: "since 19:05" },
  });

  s.mem("log line", "discount code is empty · trace t-90f", "new");
  s.step({
    title: "Click: from the graph to the logs",
    narrative: "They mark the peak and open the **logs** for the same service and the same minutes. One line comes again and again: `discount code is empty`.",
    insight: "Same labels in all systems, such as `service=\"checkout\"`. That's what makes the jump possible.",
    code: "logs",
    active: ["loki", "board"],
    packet: { edge: "loki-board", label: "19:05?", reverse: true },
    traffic: [{ edge: "loki-board", label: "code empty", tone: "danger", delay: 0.65 }],
  });

  s.mem("trace t-90f", "checkout → apply discount ✗", "new");
  s.prop("shop", "fails at", "apply discount", "danger");
  s.step({
    title: "Click: from the log to the trace",
    narrative: "The line has a trace id, **t-90f**, and it's a link. The trace shows the path of that one request: it stops in *apply discount*, new in **v7**, out since 19:04.",
    insight: "Three clicks: **that** something is wrong, **what** it is, and **where**. Without searching in three tools.",
    code: "trace",
    active: ["tempo", "board", "shop"],
    packet: { edge: "tempo-board", label: "t-90f?", reverse: true },
    traffic: [{ edge: "tempo-board", label: "discount ✗", tone: "danger", delay: 0.65 }],
  });

  s.patchInfra("shop", { status: "up" }).prop("shop", "version", "v6", "success").prop("shop", "fails at", "nowhere", "success");
  dials("40 / s", "0.2%", "0.3 s");
  s.prop("rule", "state", "Normal", "success").prop("oncall", "messages", "resolved", "success");
  s.mem("message", "resolved at 19:18", "new");
  s.step({
    title: "19:18: back to normal",
    narrative: "They go back to v6. The errors fall to 0.2%, the rule goes to *Normal*, and Grafana sends **resolved**. 13 minutes from start to end.",
    insight: "The same graph that showed the problem now shows that the fix worked. No guessing.",
    code: "fixed",
    active: ["shop", "prom", "rule", "oncall"],
    packet: { edge: "shop-prom", label: "errors ↓", tone: "success" },
    traffic: [
      { edge: "prom-rule", label: "errors 0.2%", tone: "success", delay: 0.4 },
      { edge: "rule-oncall", label: "resolved", tone: "success", delay: 0.8 },
    ],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("shop", 0, 0, { caption: "service", title: "Checkout", icon: "cart", status: "up", load: 0.45, props: [{ key: "sends", value: "900 metrics" }] });
  s.infra("board", 0, 0, { caption: "dashboard", title: "Everything", icon: "dashboard", props: [{ key: "graphs", value: "40", tone: "danger" }] });
  s.infra("oncall", 0, 0, { caption: "phone", title: "Person on call", icon: "phone", props: [{ key: "alerts", value: "0" }] });
  s.edge("shop-all", "shop", "board");
  s.edge("board-oncall", "board", "oncall", { label: "looks at" });
  s.metric("graphs", "40", { tone: "danger", bar: 1 });
  s.mem("useful graphs", "4, but which ones?");
  s.step({
    title: "A graph for everything",
    narrative: "Everyone adds a graph, and nobody removes one. Now there are **40** on one screen, all in different colours. A new colleague asks: *what should I look at?*",
    insight: "A dashboard answers one question. This one answers none.",
    code: "graphs",
    active: ["shop", "board"],
    packet: { edge: "shop-all", label: "900 metrics" },
  });
  s.infra("rules", 0, 0, { caption: "alert rules", title: "200 rules", icon: "bell", props: [{ key: "about", value: "CPU, disk, restarts" }] });
  s.edge("shop-rules", "shop", "rules");
  s.edge("rules-oncall", "rules", "oncall");
  s.metric("alert rules", "200", { tone: "danger", bar: 1 });
  s.step({
    title: "An alert for every cause",
    narrative: "They also write **200 alerts**: CPU over 80%, a restart, a queue that's a bit long. \"Better safe than sorry.\"",
    insight: "You can't list every cause. But there are only a few things that users feel.",
    code: "rules",
    active: ["shop", "rules"],
    packet: { edge: "shop-rules", label: "CPU 81%", tone: "warning" },
  });
  s.prop("oncall", "alerts", "60 last night", "danger");
  s.mem("needed an action", "0 of 60", "error");
  s.step({
    title: "60 rings in one night",
    narrative: "The phone rings 60 times. **None** of them needs anyone to do something. By morning, the person has muted the phone.",
    insight: "Every useless alert teaches people to ignore the next one. This is **alert fatigue**.",
    code: "ring",
    active: ["rules", "oncall"],
    packet: { edge: "rules-oncall", label: "CPU 81%", tone: "danger" },
    traffic: ["restart", "disk 70%", "queue 12"].map((label, i) => ({ edge: "rules-oncall", label, tone: "danger" as const, delay: (i + 1) * 0.25 })),
  });
  s.patchInfra("shop", { status: "busy" });
  s.prop("oncall", "alerts", "muted", "danger");
  s.metric("found after", "3 hours", { tone: "danger", bar: 1 });
  s.mem("the real alert", "number 47 of 60", "error");
  s.step({
    title: "The real one gets lost",
    narrative: "The next evening checkouts fail. There **is** an alert, number 47 in a long list. Nobody reads it for three hours.",
    insight: "Too many alarms and no alarm at all end the same way: your users tell you.",
    code: "lost",
    active: ["shop", "rules", "oncall"],
    packet: { edge: "rules-oncall", label: "checkout fails", tone: "danger" },
  });
  return s.steps;
}

export const grafana: PatternDefinition = {
  ...lessonInfo("grafana"),
  intent: "Put the few numbers that matter on one screen, let a rule watch them for you, and make it easy to click from a graph to the log line and the trace behind it.",
  controls: [
    {
      type: "select",
      key: "event",
      label: "What happens",
      options: [
        { value: "errors", label: "Errors rise", icon: "bug" },
        { value: "spike", label: "Only a short peak", icon: "activity" },
        { value: "nodata", label: "Numbers go missing", icon: "unplug" },
      ],
    },
    { type: "toggle", key: "noWait", label: "Alert at once", icon: "timer" },
  ],
  defaultConfig: { event: "errors", noWait: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/grafana"),
  anti: { title: "40 graphs and 200 alerts", build: buildAnti },
  guide: {
    useWhen: [
      "You have numbers, logs or traces in more than one system and want **one place** to look.",
      "Somebody is on call. Give them one dashboard, one alert and one runbook per service first.",
      "You have many similar services: one dashboard with `$service` serves them all.",
    ],
    avoidWhen: [
      "Don't alert on every cause, such as a busy CPU. Alert on errors and waiting, and show causes on the dashboard.",
      "Don't build dashboards by hand on the live system only. One wrong click and they're gone. Keep them as files.",
      "Don't use it for reports to customers or for money. Those need exact data from a database.",
    ],
    related: [
      { id: "promql", note: "The questions behind most panels and alerts." },
      { id: "prometheus", note: "The most common source of the numbers. It can also check alert rules itself." },
      { id: "monitoring", note: "What metrics, logs and traces are, and why you need all three." },
    ],
  },
  interview: {
    pitch:
      "Grafana shows data that lives somewhere else: **Prometheus** for numbers, **Loki** for logs, **Tempo** for traces. My first dashboard has the four golden signals: traffic, errors, latency and saturation, with a `$service` variable, so one dashboard fits all services. An alert fires on what users feel, for example more than 1% errors for 5 minutes, and links to a runbook. From the graph I click to the logs, and from a log line to the trace.",
    followUps: [
      {
        level: "beginner",
        q: "What's the difference between Prometheus and Grafana?",
        a: "**Prometheus** collects and stores the numbers. **Grafana** asks for them and draws them. Grafana can also ask many other systems, so one screen can show data from several places.",
      },
      {
        level: "beginner",
        q: "What belongs on a dashboard?",
        a: "Start with the four **golden signals**: traffic, errors, latency, and how full the system is. Put them at the top. Details, such as single pods or the database, come below or on a second dashboard. If nobody looks at a graph, delete it.",
      },
      {
        level: "experienced",
        q: "What does the pending period (\"for\") do?",
        a: "The condition must be true the whole time before the alert fires. With *for 5 minutes*, a short peak doesn't ring. The state goes from Normal to Pending to Firing. The price: you hear about a real problem 5 minutes later.",
      },
      {
        level: "experienced",
        q: "The alert query returns nothing. What happens?",
        a: "In Grafana the rule goes to **No Data** and, by default, sends its own alert. You can also treat it as Alerting, as Normal, or keep the last state. Choose for each rule. One case to know: *errors ÷ all* can be empty just because there were no errors yet. Add `or vector(0)` to the top part.",
      },
      {
        level: "experienced",
        q: "Should alerts live in Prometheus or in Grafana?",
        a: "Both work. Prometheus rules sit close to the data and keep working when Grafana is down. Grafana rules can use any data source and are easier to edit. Pick one as the main way, so people know where to look.",
      },
      {
        level: "senior",
        q: "How do you get from 200 alerts to a handful?",
        a: "Look at last month: which alerts led to an action? Delete the rest, or turn them into graphs. Then write one or two alerts per service on its **goal** (SLO), such as *99.9% of checkouts work*, and fire when the error budget burns too fast. Causes like CPU go on the dashboard, where people look *after* the alert.",
      },
      {
        level: "senior",
        q: "How do you manage dashboards for 50 teams?",
        a: "As files in git, with a review, loaded by provisioning, Terraform or an operator. Offer one standard dashboard per kind of service, so everyone reads it the same way. Agree on label names, such as `service` and `env`: without that, no variable and no jump to the logs will work.",
      },
    ],
    tradeoffs: [
      "A longer waiting time means fewer false alarms, but you hear about real problems later.",
      "Fewer graphs are read more often, but someone will always miss their favourite one.",
      "Dashboards in git are safe and the same everywhere, but changing one takes longer than a click.",
    ],
    numbers: [
      "4 golden signals: traffic, errors, latency, saturation",
      "Check every 1 minute, fire after 5 bad minutes: a common start",
      "0.2% errors is 1 in 500. 12% is about 1 in 8",
    ],
  },
  refactor: [
    {
      title: "Keep four graphs",
      narrative: "Traffic, errors, speed and how full it is. The other 36 go to a second page, or into the bin.",
      insight: "Now everyone knows where to look first.",
      code: "board",
      cut: ["shop-all", "rules"],
      add: ["board", "shop"],
    },
    {
      title: "Ask the right system",
      narrative: "Numbers come from Prometheus, log lines from Loki, traces from Tempo, all on one screen.",
      insight: "Same labels everywhere, so you can click from one to the next.",
      code: "sources",
      add: ["prom", "loki", "tempo"],
      wire: ["shop-prom", "shop-loki", "shop-tempo", "prom-board", "loki-board", "tempo-board"],
    },
    {
      title: "One alert that means something",
      narrative: "More than 1% errors for 5 minutes. It replaces 200 rules about causes.",
      insight: "If the phone rings, a user has a problem right now.",
      code: "rule",
      add: ["rule"],
      wire: ["prom-rule"],
    },
    {
      title: "A message that helps",
      narrative: "What is wrong, since when, a link to the graph and a link to the runbook.",
      insight: "The person can start in seconds, even at night.",
      code: "fire",
      add: ["oncall"],
      wire: ["rule-oncall"],
    },
  ],
};
