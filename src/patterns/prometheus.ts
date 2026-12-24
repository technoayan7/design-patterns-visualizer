import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

type Move = { edge: string; label: string; tone?: Tone; delay?: number; reverse?: boolean };

const TARGETS = ["shop1", "shop2", "node"] as const;
type Target = (typeof TARGETS)[number];

function meters(s: Scene) {
  s.infra("shop1", 0, 0, { caption: "pod", title: "shop-1", icon: "box", status: "up", props: [{ key: "requests", value: "1027" }] });
  s.infra("shop2", 0, 0, { caption: "pod", title: "shop-2", icon: "box", status: "up", props: [{ key: "requests", value: "980" }] });
  s.infra("node", 0, 0, { caption: "server", title: "server-1", icon: "server", status: "up", props: [{ key: "disk full", value: "61%" }] });
}

/** Prometheus asks each target for its page, and each one that is alive answers. */
function round(silent?: Target): { packet: Move; traffic: Move[] } {
  return {
    packet: { edge: "prom-shop1", label: "GET /metrics" },
    traffic: [
      { edge: "prom-shop2", label: "GET /metrics", delay: 0.12 },
      { edge: "prom-node", label: "GET /metrics", delay: 0.24 },
      ...TARGETS.map((id, i) => ({
        edge: `prom-${id}`,
        label: id === silent ? "no answer ✗" : "numbers",
        tone: id === silent ? ("danger" as const) : ("success" as const),
        reverse: true,
        delay: 0.65 + i * 0.12,
      })),
    ],
  };
}

function build(config: PatternConfig): SimStep[] {
  const dead = readBool(config, "dead");
  const restart = readBool(config, "restart");
  const userId = readBool(config, "userId");
  const s = new Scene();
  s.infra("sd", 0, 0, { caption: "knows all pods", title: "Kubernetes", icon: "helm", props: [{ key: "running", value: "2 pods, 1 server" }] });
  s.infra("prom", 0, 0, { caption: "reads the meters", title: "Prometheus", icon: "gauge", status: "up", load: 0.15, props: [{ key: "targets", value: "0" }] });
  meters(s);
  s.edge("sd-prom", "sd", "prom", { label: "list" });
  for (const id of TARGETS) s.edge(`prom-${id}`, "prom", id);

  s.metric("time series", "0").metric("reads", "every 15 s");
  s.mem("shop-1", "http_requests_total 1027");
  s.step({
    title: "Every app has a meter",
    narrative: "Think of the **electricity meter** in a house. It only counts up. Each app has one too: a small page, `/metrics`, with lines like *requests: 1027*.",
    insight: "Counting is cheap: add 1 in memory. The app doesn't store or send anything.",
    code: "meter",
    active: [...TARGETS],
  });

  s.prop("prom", "targets", "3", "accent");
  s.mem("targets", "shop-1, shop-2, server-1", "new");
  s.step({
    title: "First question: who is there?",
    narrative: "Prometheus asks Kubernetes for a list of everything that runs. When a new pod starts, it's on the list **by itself**.",
    insight: "Pods come and go all day. Nobody could keep that list by hand. This is called **service discovery**.",
    code: "discover",
    active: ["sd", "prom"],
    packet: { edge: "sd-prom", label: "2 pods, 1 server" },
  });

  s.mem("page", "plain text, one number per line", "ref");
  s.step({
    title: "Walk around and read every meter",
    narrative: "Like the person who reads the meters, Prometheus visits **each target** and copies its page. One round is called a **scrape**.",
    insight: "Prometheus comes to the app, so the app needs to know nothing about it. That's called **pull**.",
    code: "scrape",
    active: ["prom", ...TARGETS],
    ...round(),
  });

  s.infra("tsdb", 0, 0, { caption: "numbers over time", title: "Time series", icon: "database", status: "up", props: [{ key: "keeps", value: "15 days" }] });
  s.edge("prom-tsdb", "prom", "tsdb");
  s.metric("time series", "1,500", { bar: 0.03 });
  s.free("shop-1");
  s.mem("series", 'http_requests_total{pod="shop-1", status="200"}', "new").mem("12:00:00", "1027");
  s.step({
    title: "Write it down with a name and a time",
    narrative: "Each number is stored with a **name**, some **labels** such as `pod=\"shop-1\"`, and the **time**. The same name and labels again and again make one line on a graph: a **time series**.",
    insight: "Labels let you ask later: only shop-1, or only the errors, or everything together.",
    code: "store",
    active: ["prom", "tsdb"],
    packet: { edge: "prom-tsdb", label: "1,500 numbers", tone: "success" },
  });

  s.prop("shop1", "requests", "1087", "accent").prop("shop2", "requests", "1030", "accent");
  s.mem("12:00:15", "1087", "new");
  s.step({
    title: "15 seconds later, again",
    narrative: "Second round. shop-1 says **1087** now. That's 60 more in 15 seconds, so **4 requests per second**.",
    insight: "One reading says little. **Two readings** tell you the speed. 15 seconds is a common choice; if you set nothing, it's one minute.",
    code: "again",
    active: ["prom", ...TARGETS],
    ...round(),
  });

  if (restart) {
    s.prop("shop1", "requests", "12", "warning");
    s.mem("12:00:30", "12, after a restart", "error");
    s.step({
      title: "The meter jumps back to zero",
      narrative: "shop-1 restarts and counts from **0** again. The next reading is **12**, after 1087. Did it lose 1,075 requests? No.",
      insight: "A counter can only grow, so a **drop means a restart**. Prometheus counts 12 new requests and goes on. The PromQL lesson shows how.",
      code: "restart",
      active: ["prom", "shop1", "tsdb"],
      packet: { edge: "prom-shop1", label: "12", tone: "warning", reverse: true },
      traffic: [{ edge: "prom-tsdb", label: "12", delay: 0.6 }],
    });
    s.free("12:00:30");
  }

  s.prop("shop1", "in the queue", "3").prop("shop1", "under 0.5 s", restart ? "10" : "1050");
  s.mem("counter", "only grows: requests").mem("gauge", "goes up and down: queue, disk").mem("histogram", "sorts into boxes: how slow");
  s.step({
    title: "Three kinds of meters",
    narrative: "A **counter** only grows, like requests. A **gauge** goes up and down, like a thermometer: the queue, the disk. A **histogram** sorts requests into boxes: *under 0.1 s*, *under 0.5 s*.",
    insight: "Take a counter for \"how many\", a gauge for \"how much right now\", and a histogram for \"how slow\".",
    code: "kinds",
    active: ["shop1", "node"],
  });
  s.free("counter").free("gauge").free("histogram").free("page");

  if (userId) {
    s.patchInfra("prom", { status: "busy", load: 0.97 });
    s.prop("prom", "memory", "almost full", "danger");
    s.prop("shop1", "label", "user_id", "danger");
    s.metric("time series", "1,001,500", { tone: "danger", bar: 1 });
    s.mem("new label", "user_id = 1,000,000 values", "error");
    s.step({
      title: "One label too many",
      narrative: "Someone adds the label `user_id`. Each user now makes a **new time series**. A million users later, there are a million new series, and Prometheus runs out of memory.",
      insight: "Labels are for a **few** possible values: status, method, region. Put user ids into logs. This trap is called **high cardinality**.",
      code: "labels",
      active: ["shop1", "prom", "tsdb"],
      packet: { edge: "prom-shop1", label: "a huge page", tone: "danger", reverse: true },
      traffic: [
        { edge: "prom-tsdb", label: "user 1", tone: "danger", delay: 0.4 },
        { edge: "prom-tsdb", label: "user 2", tone: "danger", delay: 0.6 },
        { edge: "prom-tsdb", label: "user 1,000,000", tone: "danger", delay: 0.9 },
      ],
    });
    s.patchInfra("prom", { status: "up", load: 0.15 }).prop("prom", "memory", "fine again", "success").prop("shop1", "label", "removed", "success");
    s.metric("time series", "1,500", { bar: 0.03 });
    s.free("new label");
  }

  if (dead) {
    s.patchInfra("shop2", { status: "down" });
    s.prop("shop2", "requests", "no answer", "danger");
    s.mem('up{pod="shop-2"}', "0", "error");
    s.step({
      title: "One meter doesn't answer",
      narrative: "shop-2 is dead. Prometheus knocks and gets nothing, so it writes a line of its own: `up` is **0** for shop-2. For the others, `up` is 1.",
      insight: "That's the best part of *pull*: no answer is also an answer. If apps sent their numbers themselves, silence could mean anything.",
      code: "dead",
      active: ["prom", "shop2"],
      ...round("shop2"),
    });
  } else {
    s.patchInfra("shop2", { status: "busy" });
    s.prop("shop2", "errors", "20%", "danger");
    s.mem("rule", "errors above 5% for 5 min", "ref");
  }

  s.infra("am", 0, 0, { caption: "sorts the alarms", title: "Alertmanager", icon: "bell", status: "up", props: [{ key: "alerts", value: "0" }] });
  s.edge("prom-am", "prom", "am");
  if (dead) s.mem("rule", "up == 0 for 1 min", "ref");
  s.prop("prom", "rule", "firing", "danger");
  s.prop("am", "alerts", dead ? "1" : "2", "warning");
  s.metric("alerts", dead ? "1" : "2", { tone: "danger" });
  s.step({
    title: "A rule watches the numbers",
    narrative: dead
      ? "Prometheus checks its **rules** again and again. One says: `up == 0` for **1 minute**. shop-2 is still silent, so the rule *fires*."
      : "Prometheus checks its **rules** again and again. One says: more than **5% errors** for **5 minutes**. shop-2 is at 20% and stays there, so two alerts fire: one for the pod, one for the whole shop.",
    insight: "The waiting time matters. Without it, every short hiccup would wake somebody up.",
    code: "rule",
    active: ["prom", "am", "shop2"],
    packet: { edge: "prom-am", label: "firing", tone: "danger" },
    ...(dead ? {} : { traffic: [{ edge: "prom-am", label: "firing", tone: "danger" as const, delay: 0.35 }] }),
  });

  s.infra("phone", 0, 0, { caption: "on call", title: "Your phone", icon: "phone", props: [{ key: "messages", value: "1", tone: "warning" }] });
  s.edge("am-phone", "am", "phone");
  s.mem("message", dead ? "shop: shop-2 is down" : "shop: 2 alerts in 1 message", "new");
  s.step({
    title: "One message, to the right person",
    narrative: dead
      ? "**Alertmanager** decides who gets it: the shop team, on the phone. If 50 pods died together, you'd get **one** message, not 50."
      : "**Alertmanager** puts alerts that belong together into **one** message and sends it to the right team. Two alerts, one ring.",
    insight: "Prometheus decides *if* something is wrong. Alertmanager decides *who* hears about it, and how often.",
    code: "alert",
    active: ["am", "phone"],
    packet: { edge: "am-phone", label: dead ? "shop-2 is down" : "shop has errors", tone: "warning" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  meters(s);
  s.prop("shop1", "requests", "?").prop("shop2", "requests", "?").prop("node", "disk full", "61%");
  s.infra("users", 0, 0, { caption: "clients", title: "Shoppers", icon: "users", props: [{ key: "mood", value: "fine" }] });
  s.edge("users-shop1", "users", "shop1");
  s.edge("users-shop2", "users", "shop2");
  s.edge("shop1-node", "shop1", "node", { label: "writes files" });
  s.metric("somebody looked", "never", { tone: "warning" });
  s.mem("graphs", "none", "null");
  s.step({
    title: "Nobody reads the meters",
    narrative: "The shop runs and everyone is happy. How many requests per second? How full is the disk? **Nobody knows.**",
    insight: "A house without a meter reader works fine too, until the bill comes.",
    code: "blind",
    active: ["users", "shop1", "shop2"],
    packet: { edge: "users-shop1", label: "buy" },
    traffic: [{ edge: "users-shop2", label: "buy", delay: 0.3 }],
  });
  s.prop("node", "disk full", "85%", "warning").patchInfra("node", { load: 0.85 });
  s.step({
    title: "The disk fills up, slowly",
    narrative: "Every day the disk gets **3% fuller**. The server knows it, but it tells no one.",
    insight: "Most outages are slow. A line on a graph would have shown this one two weeks ahead.",
    code: "slow",
    active: ["shop1", "node"],
    packet: { edge: "shop1-node", label: "more files", tone: "warning" },
    traffic: [{ edge: "shop1-node", label: "more files", tone: "warning", delay: 0.5 }],
  });
  s.prop("node", "disk full", "100%", "danger").patchInfra("node", { status: "down", load: 1 });
  s.patchInfra("shop1", { status: "down" });
  s.prop("users", "mood", "angry", "danger");
  s.mem("orders", "can't be saved", "error");
  s.step({
    title: "Day 13: full",
    narrative: "The disk is full, and shop-1 can't save orders any more. Half of the shoppers see an error.",
    insight: "The app didn't break today. It has been breaking for 13 days.",
    code: "full",
    active: ["shop1", "node", "users"],
    packet: { edge: "shop1-node", label: "no space left ✗", tone: "danger" },
    traffic: [{ edge: "users-shop1", label: "error ✗", tone: "danger", reverse: true, delay: 0.7 }],
  });
  s.metric("somebody looked", "after 2 hours", { tone: "danger", bar: 1 });
  s.mem("found by", "an angry phone call", "error");
  s.step({
    title: "The users are your alarm",
    narrative: "After two hours a shopper calls. Only now somebody logs in and looks. **When** did it start? How many orders are lost? There are no old numbers to check.",
    insight: "You can't go back and measure yesterday. The meter reader must be there **before** the problem.",
    code: "users",
    active: ["users"],
    packet: { edge: "users-shop1", label: "it's broken!", tone: "danger" },
  });
  return s.steps;
}

export const prometheus: PatternDefinition = {
  ...lessonInfo("prometheus"),
  intent: "Each app shows its numbers on a small page. Prometheus visits all of them every few seconds, stores the numbers with the time, and raises an alarm when a rule says so.",
  controls: [
    { type: "toggle", key: "dead", label: "A target dies", icon: "power" },
    { type: "toggle", key: "restart", label: "A counter restarts", icon: "reset" },
    { type: "toggle", key: "userId", label: "User id as a label", icon: "user" },
  ],
  defaultConfig: { dead: false, restart: false, userId: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/prometheus"),
  anti: { title: "Meters that nobody reads", build: buildAnti },
  guide: {
    useWhen: [
      "You run services, above all on **Kubernetes**, and want graphs and alerts from numbers.",
      "Things come and go all the time, and the list of what to watch must follow by itself.",
      "You want alarms on a trend (\"more errors than usual\"), not on single events.",
    ],
    avoidWhen: [
      "You need every single event, such as each payment. That's a job for **logs** or a database.",
      "The numbers must be exact, for example for a bill. Prometheus may miss a reading and works with averages.",
      "Don't use it for jobs that live a few seconds only: they're gone before the next visit. They can leave their numbers at a **Pushgateway**.",
    ],
    related: [
      { id: "promql", note: "The language to ask questions about the numbers that Prometheus stored." },
      { id: "grafana", note: "Draws the numbers on a screen that a person can read in seconds." },
      { id: "monitoring", note: "The bigger picture: numbers, logs and traces together." },
    ],
  },
  interview: {
    pitch:
      "Prometheus collects numbers by **pulling** them. Every app has a `/metrics` page with plain text. Prometheus finds its targets through service discovery, reads each page every 15 seconds or so, and stores the values as **time series**: a name, some labels and a time. Rules run on that data. When one fires, **Alertmanager** groups the alerts and sends them to the right person.",
    followUps: [
      {
        level: "beginner",
        q: "What are counters, gauges and histograms?",
        a: "A **counter** only grows, like the number of requests. A **gauge** can go up and down, like memory in use. A **histogram** counts how many values fall into each size, such as *under 0.1 s*, so you can work out the p95.",
      },
      {
        level: "beginner",
        q: "What does up == 0 mean?",
        a: "`up` is a number that Prometheus writes for each target on every visit: 1 if the page could be read, 0 if not. `up == 0` finds everything that doesn't answer. It's the first alert most teams write.",
      },
      {
        level: "experienced",
        q: "Why pull and not push?",
        a: "With **pull**, Prometheus knows what should be there, so it notices when something is missing. Apps stay simple, and a slow Prometheus can't slow them down. **Push** is better for very short jobs, or when a firewall lets nobody in. Prometheus can also receive data when you turn that on, for example from OpenTelemetry.",
      },
      {
        level: "experienced",
        q: "What is high cardinality, and how do you find it?",
        a: "Too many different label values. Every combination is its own series in memory: 5 methods × 10 status codes × 100 pods = 5,000 series for one metric. Add a user id and it explodes. Look at the *TSDB status* page in Prometheus, or run `topk(10, count by (__name__) ({__name__=~\".+\"}))`.",
      },
      {
        level: "experienced",
        q: "How long does it keep data?",
        a: "**15 days** unless you change it. One Prometheus is one machine with one disk, without copies. To keep months or years, send the data on to a system such as **Thanos** or **Mimir**, which store it in cheap object storage.",
      },
      {
        level: "senior",
        q: "How do you make Prometheus itself reliable?",
        a: "Run **two** with the same config. Both read everything, and Alertmanager removes the double alerts. Run several Alertmanagers as a cluster too. And add a *dead man's switch*: an alert that always fires, sent to an outside service that calls you when it **stops**.",
      },
      {
        level: "senior",
        q: "One Prometheus isn't enough any more. What now?",
        a: "First drop what nobody uses: old metrics, labels with many values, histograms with too many boxes. Then split by team or by cluster, one Prometheus each. For one view over all of them, use Thanos or Mimir on top. Slow graphs often need only a **recording rule**, which saves the result of a heavy query.",
      },
    ],
    tradeoffs: [
      "Pull shows you what's missing, but Prometheus must be able to reach every target.",
      "Reading more often gives finer graphs and faster alerts, and costs more storage.",
      "More labels answer more questions, but every new value makes a new series.",
    ],
    numbers: [
      "Default: a visit every minute. Common choice: every 15–30 seconds",
      "Data is kept 15 days by default, at about 1–2 bytes per number",
      "1,500 series ÷ 15 s = 100 numbers per second, which is very little",
      "Alertmanager waits 30 s to group new alerts and repeats an open one after 4 hours (defaults)",
    ],
  },
  refactor: [
    {
      title: "Send someone to read the meters",
      narrative: "Prometheus visits every target and copies its `/metrics` page.",
      insight: "The apps don't change much: they only show numbers they already know.",
      code: "scrape",
      cut: ["users", "shop1-node"],
      add: ["prom", "shop1", "shop2", "node"],
      wire: ["prom-shop1", "prom-shop2", "prom-node"],
    },
    {
      title: "Let the list write itself",
      narrative: "Kubernetes tells Prometheus which pods exist right now.",
      insight: "A new pod is watched from its first minute, and nobody edits a list.",
      code: "discover",
      add: ["sd"],
      wire: ["sd-prom"],
    },
    {
      title: "Keep the numbers",
      narrative: "Every reading is stored with its labels and its time.",
      insight: "Now you can look back: when did it start?",
      code: "store",
      add: ["tsdb"],
      wire: ["prom-tsdb"],
    },
    {
      title: "Let the numbers call you",
      narrative: "Rules watch the data. Alertmanager groups the alerts and sends one message to the right team.",
      insight: "A disk that fills up in 13 days calls you on day 5, in office hours.",
      code: "alert",
      add: ["am", "phone"],
      wire: ["prom-am", "am-phone"],
    },
  ],
};
