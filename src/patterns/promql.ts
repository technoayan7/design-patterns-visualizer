import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

const QUESTIONS = ["speed", "count", "errors", "p95"] as const;
type Question = (typeof QUESTIONS)[number];
type Move = { edge: string; label: string; tone?: Tone; delay?: number; reverse?: boolean };

const IDS = ["s1", "s2", "s3"] as const;
/** One reading a minute, from 12:00:30 to 12:04:30. The question is asked at 12:05:00. */
const SPAN = 240;
const WINDOW = 300;

interface Series {
  name: string;
  label: string;
  readings: number[];
  /** The same readings when the app restarts between the third and the fourth one. */
  restarted?: number[];
}

const REQUESTS: Series[] = [
  { name: "pod-1 · 200", label: 'pod="pod-1", status="200"', readings: [1000, 1240, 1480, 1700, 1960], restarted: [1000, 1240, 1480, 200, 460] },
  { name: "pod-2 · 200", label: 'pod="pod-2", status="200"', readings: [5000, 5340, 5670, 6010, 6344] },
  { name: "pod-2 · 500", label: 'pod="pod-2", status="500"', readings: [20, 44, 68, 92, 116] },
];
const BUCKETS: Series[] = [
  { name: "≤ 0.25 s", label: 'le="0.25"', readings: [3000, 3360, 3720, 4080, 4440], restarted: [3000, 3360, 3720, 300, 660] },
  { name: "≤ 0.5 s", label: 'le="0.5"', readings: [4500, 5040, 5580, 6120, 6660], restarted: [4500, 5040, 5580, 450, 990] },
  { name: "≤ 1 s", label: 'le="1"', readings: [5000, 5600, 6200, 6800, 7400], restarted: [5000, 5600, 6200, 500, 1100] },
];

/** How much a counter grew. A smaller reading means it started again at 0. */
const growth = (r: number[]) => r.slice(1).reduce((sum, value, i) => sum + (value < r[i] ? value : value - r[i]), 0);
const add = (values: number[]) => values.reduce((a, b) => a + b, 0);
/** Up to two decimals, and only the ones that are needed. */
const num = (n: number) => Number(n.toFixed(2)).toLocaleString("en");

function build(config: PatternConfig): SimStep[] {
  const question: Question = readString(config, "question", QUESTIONS, "speed");
  const reset = readBool(config, "reset");
  const short = readBool(config, "short");
  const p95 = question === "p95";
  const count = question === "count";
  const metric = p95 ? "http_request_duration_seconds_bucket" : "http_requests_total";
  const func = count ? "increase" : "rate";
  const lines = (p95 ? BUCKETS : REQUESTS).map((s) => ({ ...s, readings: reset && s.restarted ? s.restarted : s.readings }));
  const grown = lines.map((l) => growth(l.readings));
  const rates = grown.map((g) => g / SPAN);
  const values = count ? rates.map((r) => r * WINDOW) : rates;
  const unit = count ? "" : " / s";

  const s = new Scene();
  lines.forEach((l, i) => {
    s.infra(IDS[i], 0, 0, {
      caption: p95 ? "counter: how many took" : "counter",
      title: l.name,
      icon: p95 ? "timer" : "hash",
      props: [
        { key: "12:00:30", value: num(l.readings[0]) },
        { key: "12:04:30", value: num(l.readings[4]) },
      ],
    });
  });
  s.mem("query", metric, "ref");
  s.metric("answer", "?");
  s.step({
    title: "A counter only goes up",
    narrative: p95
      ? "How slow are we? The app sorts each request into **boxes**: how many took *0.25 s or less*, *0.5 s or less*, *1 s or less*. Each box is a counter, like the distance in a car."
      : "Think of the **total distance** in a car. It only grows: 1,000, 1,240, 1,480. It doesn't tell you how fast you drive. A request counter is the same.",
    insight: p95
      ? "A slow request is counted in the big boxes only, a fast one in all of them. The last box, `+Inf`, holds everything. Here that's the same as ≤ 1 s."
      : "The number itself is useless. The answer is in **how much it grew**, and in how much time.",
    code: "raw",
    active: [...IDS],
  });

  s.infra("pick", 0, 0, { caption: "which numbers", title: "Select", icon: "search", props: [{ key: "job", value: "shop" }] });
  for (const id of IDS) s.edge(`${id}-pick`, id, "pick");
  s.mem("query", `${metric}{job="shop"}`, "ref");
  s.step({
    title: "1. Pick the lines",
    narrative: `\`{job="shop"}\` picks every line with that label. Here that's **three**: ${lines.map((l) => `\`${l.label}\``).join(", ")}.`,
    insight: "Each different set of labels is its own line, with its own numbers. Don't mix them yet.",
    code: "select",
    active: [...IDS, "pick"],
    packet: { edge: "s1-pick", label: num(lines[0].readings[4]) },
    traffic: [
      { edge: "s2-pick", label: num(lines[1].readings[4]), delay: 0.2 },
      { edge: "s3-pick", label: num(lines[2].readings[4]), delay: 0.4 },
    ],
  });

  const readings = (n: number): { packet: Move; traffic: Move[] } => ({
    packet: { edge: "s1-pick", label: `${n} reading${n > 1 ? "s" : ""}` },
    traffic: [
      { edge: "s2-pick", label: `${n} reading${n > 1 ? "s" : ""}`, delay: 0.2 },
      { edge: "s3-pick", label: `${n} reading${n > 1 ? "s" : ""}`, delay: 0.4 },
    ],
  });
  if (short) {
    s.prop("pick", "window", "1 minute", "danger").prop("pick", "readings", "1 each", "danger");
    s.mem("query", `${metric}{job="shop"}[1m]`, "error");
    s.metric("answer", "empty", { tone: "danger" });
    s.step({
      title: "A window that's too short",
      narrative: "Someone writes `[1m]`. There is one reading a minute, so the window holds just **one**. You can't see growth with one number, and the graph stays **empty**.",
      insight: "An empty graph often means this, not \"no traffic\". Two readings are the minimum, and one missed visit breaks it.",
      code: "window",
      active: [...IDS, "pick"],
      ...readings(1),
    });
    s.metric("answer", "?");
  }

  s.prop("pick", "window", "5 minutes", "accent").prop("pick", "readings", "5 each", "accent");
  s.mem("query", `${metric}{job="shop"}[5m]`, "ref");
  s.mem(lines[0].name, lines[0].readings.map(num).join(" → "), "new");
  s.step({
    title: "2. Look back five minutes",
    narrative: `\`[5m]\` takes all readings of the last five minutes. There is one a minute, so each line gives **five**: ${lines[0].readings.map(num).join(", ")}.`,
    insight: "Make the window at least **four times** as long as the time between readings. Then one lost reading doesn't hurt.",
    code: "window",
    active: [...IDS, "pick"],
    ...readings(5),
  });

  if (reset) {
    s.prop("s1", "restart", "at 12:03", "warning");
    s.mem("growth", lines[0].readings.slice(1).map((v, i) => num(v < lines[0].readings[i] ? v : v - lines[0].readings[i])).join(" + "), "new");
    s.step({
      title: "The counter falls to zero",
      narrative: `The app restarted at 12:03. The readings say **${num(lines[0].readings[2])}**, then **${num(lines[0].readings[3])}**. A counter can't shrink, so this means: it began again at 0, and ${num(lines[0].readings[3])} new ones came in.`,
      insight: `\`${func}()\` does this for you. "Last minus first" would give ${num(lines[0].readings[4] - lines[0].readings[0])} here, which is nonsense.`,
      code: "reset",
      active: ["s1", "pick"],
      packet: { edge: "s1-pick", label: `${num(lines[0].readings[2])} → ${num(lines[0].readings[3])}`, tone: "warning" },
    });
  }

  s.infra("rate", 0, 0, {
    caption: "for each line",
    title: `${func}()`,
    icon: "trending",
    props: lines.map((l, i) => ({ key: l.name, value: `${num(values[i])}${unit}`, tone: "accent" as const })),
  });
  s.edge("pick-rate", "pick", "rate");
  s.free("growth").free(lines[0].name);
  s.mem("query", `${func}(${metric}{job="shop"}[5m])`, "ref");
  s.mem("step by step", `${num(grown[0])} in ${SPAN} s = ${num(rates[0])} per second`, "new");
  s.step({
    title: count ? "3. increase(): how many" : "3. rate(): how fast",
    narrative: count
      ? `${p95 ? `The box ${lines[0].name}` : lines[0].name} grew by **${num(grown[0])}** between its first and last reading. That took ${SPAN} seconds, so ${num(rates[0])} per second. For the full 300 seconds: ${num(rates[0])} × 300 = **${num(values[0])}**.`
      : `${p95 ? `The box ${lines[0].name}` : lines[0].name} grew by **${num(grown[0])}** between its first and last reading. That took ${SPAN} seconds. So ${num(grown[0])} ÷ ${SPAN} = **${num(rates[0])} per second**.`,
    insight: count ? "`increase()` is `rate()` × the seconds in the window. It's the same thing, only easier to read." : "It's the **average** speed over the window. A longer window gives a calmer line, a shorter one reacts faster.",
    code: "rate",
    active: ["pick", "rate"],
    packet: { edge: "pick-rate", label: "3 lines × 5" },
  });

  if (count) {
    s.mem("step by step", `${num(grown[0])} seen in 240 s, ${num(values[0])} in 300 s`, "new");
    s.step({
      title: "Why isn't it a whole number?",
      narrative: `We *saw* ${num(grown[0])} requests, but the answer says **${num(values[0])}**. The readings cover 240 of the 300 seconds, so Prometheus **stretches** the growth to the full window.`,
      insight: "With one request more, the answer would be a fraction, like 1201.25. It's a very good guess, but don't use it to write a bill.",
      code: "stretch",
      active: ["rate"],
      packet: { edge: "pick-rate", label: "240 s → 300 s", tone: "warning" },
    });
  }

  const total = add(values);
  const bad = rates[2];
  const totals = question === "errors" ? [{ key: "status 200", value: `${num(rates[0] + rates[1])} / s` }, { key: "status 500", value: `${num(bad)} / s`, tone: "danger" as const }] : p95 ? lines.map((l, i) => ({ key: l.name, value: `${num(rates[i])} / s` })) : [{ key: "all lines", value: `${num(total)}${unit}`, tone: "accent" as const }];
  const by = question === "errors" ? "sum by (status)" : p95 ? "sum by (le)" : "sum";
  s.infra("sum", 0, 0, { caption: "now put together", title: question === "speed" || count ? "sum()" : by, icon: "layers", props: totals });
  s.edge("rate-sum", "rate", "sum");
  s.mem("query", `${by}(${func}(${metric}{job="shop"}[5m]))`, "ref");
  s.mem(
    "step by step",
    question === "errors"
      ? `200: ${num(rates[0])} + ${num(rates[1])} · 500: ${num(bad)}`
      : p95
        ? "add the pods, keep the boxes apart"
        : `${values.map(num).join(" + ")} = ${num(total)}`,
    "new",
  );
  const before = add(lines.map((l) => l.readings[2]));
  const after = add(lines.map((l) => l.readings[3]));
  s.step({
    title: question === "errors" ? "4. One number per status" : p95 ? "4. One number per box" : "4. Add the lines together",
    narrative:
      question === "errors"
        ? `\`sum by (status)\` adds the pods, but keeps the status apart. Good requests: **${num(rates[0] + rates[1])}** per second. Failed ones: **${num(bad)}** per second.`
        : p95
          ? `\`sum by (le)\` adds all pods, but keeps the boxes apart. \`le\` means *less or equal*. Per second, **${num(rates[0])}** took 0.25 s or less, **${num(rates[1])}** took 0.5 s or less, and all **${num(rates[2])}** took 1 s or less.`
          : `Now the lines can be added: ${values.map(num).join(" + ")} = **${num(total)}**${count ? " requests" : " per second"}, for the whole shop.`,
    insight:
      reset && !p95
        ? `Always \`${func}\` first, then \`sum\`. Added first, the lines fall from ${num(before)} to ${num(after)}. That looks as if *everything* restarted, and you'd count ${num(after)} new requests.`
        : `Always \`${func}\` first, then \`sum\`. If you add the counters first, nobody can see that one of them restarted.`,
    code: "sum",
    active: ["rate", "sum"],
    packet: { edge: "rate-sum", label: `${num(values[0])}${unit}` },
    traffic: [
      { edge: "rate-sum", label: `${num(values[1])}${unit}`, delay: 0.3 },
      { edge: "rate-sum", label: `${num(values[2])}${unit}`, tone: question === "errors" ? "danger" : undefined, delay: 0.6 },
    ],
  });

  let answer = `${num(total)}${count ? "" : " / s"}`;
  let last = "sum";
  if (question === "errors") {
    const share = (bad / total) * 100;
    answer = `${share.toFixed(1)}%`;
    last = "extra";
    s.infra("extra", 0, 0, { caption: "a share, not a number", title: "errors ÷ all", icon: "scale", props: [{ key: "share", value: answer, tone: "danger" }] });
    s.edge("sum-extra", "sum", "extra");
    s.mem("query", `sum(rate(…{status=~"5.."}[5m])) / sum(rate(…[5m]))`, "ref").mem("step by step", `${num(bad)} ÷ ${num(total)} = ${answer}`, "new");
    s.step({
      title: "5. Divide: the share of errors",
      narrative: `${num(bad)} failed requests per second: is that a lot? It depends on all of them. ${num(bad)} ÷ ${num(total)} = **${answer}**. So about 1 in 25 requests fails.`,
      insight: "Set alerts on the **share**. It means the same at night and at noon, while a plain number of errors grows with the traffic.",
      code: "divide",
      active: ["sum", "extra"],
      packet: { edge: "sum-extra", label: `${num(bad)} / s`, tone: "danger" },
      traffic: [{ edge: "sum-extra", label: `${num(total)} / s`, delay: 0.35 }],
    });
  } else if (p95) {
    const rank = rates[2] * 0.95;
    const seconds = 0.5 + 0.5 * ((rank - rates[1]) / (rates[2] - rates[1]));
    answer = `${num(seconds)} s`;
    last = "extra";
    s.infra("extra", 0, 0, { caption: "find the 95th", title: "histogram_quantile", icon: "target", props: [{ key: "p95", value: answer, tone: "accent" }] });
    s.edge("sum-extra", "sum", "extra");
    s.mem("query", `histogram_quantile(0.95, sum by (le) (rate(…_bucket[5m])))`, "ref").mem("step by step", `95% of ${num(rates[2])} = ${num(rank)}, inside the box 0.5–1 s`, "new");
    s.step({
      title: "5. Where is number 95 of 100?",
      narrative: `95% of ${num(rates[2])} is **${num(rank)}**. Up to 0.5 s there are only ${num(rates[1])}, up to 1 s all ${num(rates[2])}. So it's **between 0.5 and 1 second**, half of the way: **${answer}**.`,
      insight: "Inside a box, Prometheus guesses with a straight line. Put box edges close to the limit you care about, or the guess is rough.",
      code: "quantile",
      active: ["sum", "extra"],
      packet: { edge: "sum-extra", label: `box ${num(rates[1])} … ${num(rates[2])}` },
    });
  }

  s.infra("answer", 0, 0, { caption: "graph or alert", title: "Your answer", icon: "chart", props: [{ key: "at 12:05", value: answer, tone: question === "errors" ? "danger" : "success" }] });
  s.edge("to-answer", last, "answer");
  s.metric("answer", answer, { tone: question === "errors" ? "danger" : "success" });
  const meaning = {
    speed: `The shop gets **${answer.replace(" / s", " requests per second")}**. For a graph, Prometheus asks the same question again for each point in time and draws a line.`,
    count: `About **${answer} requests** in the last five minutes. For a day, write \`[1d]\` and nothing else changes.`,
    errors: `**${answer}** of all requests fail. The same query is an alert if you add a limit: \`> 0.01\` means *more than 1%*.`,
    p95: `95 of 100 requests are done in **${answer}** or less. The other 5 wait longer. The average would have hidden them.`,
  }[question];
  s.step({
    title: "The answer",
    narrative: meaning,
    insight: "Read a query from the **inside to the outside**: pick, window, rate, sum. It's how Prometheus works on it too.",
    code: "answer",
    active: [last, "answer"],
    packet: { edge: "to-answer", label: answer, tone: question === "errors" ? "danger" : "success" },
  });

  if (question === "speed") {
    const [prev, now] = lines[0].readings.slice(-2);
    s.mem("step by step", `irate: (${num(now)} - ${num(prev)}) ÷ 60 = ${num((now - prev) / 60)}`, "value");
    s.step({
      title: "The nervous brother: irate()",
      narrative: `\`irate()\` looks only at the **last two** readings: ${num(prev)} and ${num(now)}. That's ${num((now - prev) / 60)} per second for pod-1, while \`rate()\` says ${num(rates[0])}.`,
      insight: "`irate` shows short peaks on a graph, but it jumps around. For alerts, take `rate`.",
      code: "irate",
      active: ["s1", "pick"],
      packet: { edge: "s1-pick", label: `${num(prev)} → ${num(now)}`, tone: "warning" },
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  const [a, b] = REQUESTS;
  const box = (id: string, title: string, first: string, last: string) =>
    s.infra(id, 0, 0, { caption: "counter", title, icon: "hash", props: [{ key: "before", value: first }, { key: "now", value: last }] });
  box("s1", a.name, "1,240", "1,480");
  box("s2", b.name, "5,340", "5,670");
  s.infra("answer", 0, 0, { caption: "graph", title: "Your answer", icon: "chart", props: [{ key: "shows", value: "7,150, rising" }] });
  s.edge("s1-answer", "s1", "answer");
  s.edge("s2-answer", "s2", "answer");
  s.metric("says", "7,150");
  s.metric("truth", "about 9 / s", { tone: "success" });
  s.mem("query", "sum(http_requests_total)", "error");
  s.step({
    title: "Draw the counter itself",
    narrative: "Someone puts the raw counter on the screen. The line goes up, and up, and up. Is the shop busy? Is it quiet? **You can't tell.**",
    insight: "It's like reading the total distance of a car to find out if it's speeding.",
    code: "raw",
    active: ["s1", "s2", "answer"],
    packet: { edge: "s1-answer", label: "1,480" },
    traffic: [{ edge: "s2-answer", label: "5,670", delay: 0.3 }],
  });
  s.prop("s1", "before", "1,480").prop("s1", "now", "200", "danger").prop("s2", "before", "5,670").prop("s2", "now", "6,010").prop("answer", "shows", "6,210, a drop", "danger");
  s.metric("says", "6,210, falling", { tone: "danger" });
  s.mem("pod-1", "restarted, starts at 0", "error");
  s.step({
    title: "A restart looks like a disaster",
    narrative: "pod-1 restarts and counts from 0. The line **falls off a cliff**. The phone rings, and people look for lost customers who were never lost.",
    insight: "Counters live in the app's memory. Each release sets them back to 0.",
    code: "drop",
    active: ["s1", "answer"],
    packet: { edge: "s1-answer", label: "1,480 → 200", tone: "danger" },
    traffic: [{ edge: "s2-answer", label: "6,010", delay: 0.4 }],
  });
  s.prop("answer", "shows", "103.5 / s", "danger");
  s.metric("says", "103.5 / s", { tone: "danger" });
  s.mem("query", "speed of the sum, not sum of the speeds", "error");
  s.step({
    title: "Add first, then ask for the speed",
    narrative: "They add the counters and *then* work out the speed. The total falls from 7,150 to 6,210. The query thinks that **everything restarted**, and counts 6,210 new requests in one minute.",
    insight: "103.5 per second instead of 9. The mistake is only the order: first the speed of each line, then the sum.",
    code: "sumfirst",
    active: ["s1", "s2", "answer"],
    packet: { edge: "s1-answer", label: "200", tone: "danger" },
    traffic: [{ edge: "s2-answer", label: "+ 6,010", tone: "danger", delay: 0.3 }],
  });
  s.infra("s1", 0, 0, { caption: "990 requests", title: a.name, icon: "hash", props: [{ key: "average", value: "0.1 s" }] });
  s.infra("s2", 0, 0, { caption: "10 requests", title: b.name, icon: "hash", props: [{ key: "average", value: "2.1 s", tone: "danger" }] });
  s.prop("answer", "shows", "1.1 s", "danger");
  s.metric("says", "1.1 s", { tone: "danger" }).metric("truth", "0.12 s", { tone: "success" });
  s.free("pod-1").mem("query", "avg of two averages", "error");
  s.step({
    title: "The average of averages",
    narrative: "pod-1 answered 990 requests in 0.1 s. pod-2 answered 10 requests in 2.1 s. The screen shows the middle, **1.1 s**. The true average is **0.12 s**.",
    insight: "A pod with 10 requests must not count as much as one with 990. The same is true for a p95: you can't average it.",
    code: "average",
    active: ["s1", "s2", "answer"],
    packet: { edge: "s1-answer", label: "0.1 s" },
    traffic: [{ edge: "s2-answer", label: "2.1 s", tone: "danger", delay: 0.3 }],
  });
  return s.steps;
}

export const promql: PatternDefinition = {
  ...lessonInfo("promql"),
  intent: "A counter only grows, so its number says little. PromQL looks at how much it grew in a time window, and turns that into a speed, a count, a share or a p95.",
  controls: [
    {
      type: "select",
      key: "question",
      label: "Your question",
      options: [
        { value: "speed", label: "Per second", icon: "gauge" },
        { value: "count", label: "How many in 5 min", icon: "hash" },
        { value: "errors", label: "Share of errors", icon: "bug" },
        { value: "p95", label: "p95", icon: "timer" },
      ],
    },
    { type: "toggle", key: "reset", label: "App restarts", icon: "reset" },
    { type: "toggle", key: "short", label: "Window too short", icon: "minimize" },
  ],
  defaultConfig: { question: "speed", reset: false, short: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/promql"),
  anti: { title: "Draw the raw counter", build: buildAnti },
  guide: {
    useWhen: [
      "`rate()` for graphs and alerts: requests, errors or bytes **per second**.",
      "`increase()` when a person reads the number: *how many orders in the last hour*.",
      "`histogram_quantile()` for **p95** and p99, always with `sum by (le)` inside.",
    ],
    avoidWhen: [
      "Don't use `rate()` on a **gauge**, such as memory or a queue. Use the value itself, `avg_over_time()` or `deriv()`.",
      "Don't use the result for a bill. It's a good estimate, not an exact count.",
      "Don't average a p95 over pods. Add the boxes first, then work out the p95 once.",
    ],
    related: [
      { id: "prometheus", note: "Collects the readings that these queries work on." },
      { id: "grafana", note: "Shows the answers as graphs and turns them into alerts." },
      { id: "hpa", note: "Can use such a query to decide how many pods to run." },
    ],
  },
  interview: {
    pitch:
      "Counters only grow, so I never look at the raw value. I take a window, like `[5m]`, and use `rate()` to get the average growth **per second**, or `increase()` for the total in that window. Both handle restarts. Then I `sum` over the pods: **rate first, then sum**. Errors divided by all requests gives the error share, and `histogram_quantile` over `sum by (le)` of the bucket rates gives the p95.",
    followUps: [
      {
        level: "beginner",
        q: "What's the difference between rate and increase?",
        a: "`rate` says how many **per second**, `increase` says how many **in the whole window**. `increase` is `rate` × the seconds of the window. 4 per second over 5 minutes is 1,200.",
      },
      {
        level: "beginner",
        q: "What does [5m] mean?",
        a: "All readings of the last five minutes, for each line. `rate()` needs such a list, not a single value. Without it you get the error *expected type range vector*.",
      },
      {
        level: "experienced",
        q: "Why does increase() return 1201.25? You can't have a quarter of a request.",
        a: "The readings never sit exactly at the edges of the window. Prometheus sees the growth between the first and the last reading, and stretches it to the full window. That gives a fraction. It's right on average, but not an exact count.",
      },
      {
        level: "experienced",
        q: "How do you choose the window?",
        a: "At least **four times** the time between two readings, so it still works when one is missing. With a reading every 15 s, that's 1 minute or more. In Grafana, `$__rate_interval` does this for you. For alerts take 5 minutes or more, so a short peak doesn't fire.",
      },
      {
        level: "experienced",
        q: "Why rate first and then sum?",
        a: "`rate` sees a restart because a line drops. If you add the lines first, one restart looks like a small dip, `rate` thinks the whole sum restarted, and you get a huge false peak. So `sum(rate(x[5m]))`, never `rate(sum(x))`.",
      },
      {
        level: "senior",
        q: "How exact is a p95 from a histogram?",
        a: "Only as exact as the boxes. If the p95 lies between 0.5 s and 1 s, Prometheus draws a straight line between them. If it's above the biggest box, you just get that box's edge. So put edges around your goal. **Native histograms** choose many small boxes by themselves and are more exact.",
      },
      {
        level: "senior",
        q: "A dashboard query takes 30 seconds. What do you do?",
        a: "Look at how many lines it reads. Filter by label **inside** the braces, not afterwards. Save the result as a **recording rule**: Prometheus works it out every minute and stores it as a new, small series. And shorten the time range, or use a bigger step.",
      },
    ],
    tradeoffs: [
      "A long window is calm but reacts late. A short one reacts fast but jumps, and can be empty.",
      "`rate` is steady and good for alerts. `irate` shows peaks, but only looks at two readings.",
      "More histogram boxes give a better p95, and each box is one more series for every pod.",
    ],
    numbers: [
      "Window: at least 4 × the time between readings",
      "4 per second × 300 seconds = 1,200 in 5 minutes",
      "A rate needs at least 2 readings in the window, or the result is empty",
    ],
  },
  refactor: [
    {
      title: "Pick lines and a window",
      narrative: "Take the lines you need, and all their readings of the last five minutes.",
      insight: "Growth needs time. One number alone has no speed.",
      code: "window",
      cut: ["answer"],
      add: ["s1", "s2", "s3", "pick"],
      wire: ["s1-pick", "s2-pick", "s3-pick"],
    },
    {
      title: "Get the speed of each line",
      narrative: "`rate()` works on every line alone, and handles a restart.",
      insight: "This is the step that turns a useless number into a useful one.",
      code: "rate",
      add: ["rate"],
      wire: ["pick-rate"],
    },
    {
      title: "Then add them",
      narrative: "`sum()` puts the speeds of all pods together.",
      insight: "The order matters: first `rate`, then `sum`.",
      code: "sum",
      add: ["sum"],
      wire: ["rate-sum"],
    },
    {
      title: "Show the answer",
      narrative: "Now the graph shows requests per second, and a restart is invisible.",
      insight: "A line that goes up really means more traffic.",
      code: "answer",
      add: ["answer"],
      wire: ["to-answer"],
    },
  ],
};
