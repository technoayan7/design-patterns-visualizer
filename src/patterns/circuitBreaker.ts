import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

const HEALTH = ["healthy", "recovers", "down"] as const;
type Health = (typeof HEALTH)[number];

const SAVED = "Cloudy 28°C";
const FRESH = "Sunny 31°C";

function stage(s: Scene, health: Health) {
  s.uml("app", 0, 0, {
    title: "WeatherApp",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "screen", value: "loading…" }],
    methods: ["refresh()"],
  });
  s.uml("breaker", 0, 0, {
    title: "CircuitBreaker",
    stereotype: "class",
    icon: "shield",
    note: "like the fuse box at home",
    props: [
      { key: "state", value: "CLOSED", tone: "success" },
      { key: "failures", value: "0 / 3" },
    ],
    methods: ["call()"],
  });
  s.uml("service", 0, 0, {
    title: "WeatherService",
    stereotype: "external",
    icon: "globe",
    props: [{ key: "status", value: health === "healthy" ? "up" : "down", tone: health === "healthy" ? "success" : "danger" }],
    methods: ["fetch()"],
  });
  s.uml("cache", 0, 0, {
    title: "SavedForecast",
    stereotype: "class",
    icon: "database",
    props: [{ key: "forecast", value: SAVED }],
    methods: ["read()"],
  });
  s.edge("app-breaker", "app", "breaker", { label: "call()" });
  s.edge("breaker-svc", "breaker", "service", { label: "fetch()" });
  s.edge("breaker-cache", "breaker", "cache", { label: "fallback" });
}

function state(s: Scene, value: "CLOSED" | "OPEN" | "HALF_OPEN") {
  const tone: Tone = value === "CLOSED" ? "success" : value === "OPEN" ? "danger" : "warning";
  s.prop("breaker", "state", value, tone);
  s.mem("breaker.state", value, value === "OPEN" ? "error" : "value");
}

function build(config: PatternConfig): SimStep[] {
  const health = readString(config, "health", HEALTH, "recovers");
  const s = new Scene();
  stage(s, health);
  s.mem("breaker.state", "CLOSED").mem("failures", 0);

  s.step({
    title: "The breaker starts CLOSED",
    narrative: "Like the fuse box at home: **CLOSED** means power (requests) flows normally. The app never calls the weather service directly, it always goes through the breaker.",
    insight: "One small object in the middle decides whether a call is worth making.",
    code: "closed",
    active: ["app", "breaker"],
  });

  if (health === "healthy") {
    s.step({
      title: "You pull down to refresh",
      narrative: "The app asks the breaker for the forecast.",
      insight: "The app's code is the same whether the service is up or down.",
      code: "loop",
      active: ["app", "breaker"],
      packet: { edge: "app-breaker", label: "call()" },
      calls: { app: "refresh()", breaker: "call()" },
    });
    s.step({
      title: "CLOSED: pass the call through",
      narrative: "The breaker is CLOSED, so it simply calls `WeatherService.fetch()`.",
      insight: "When all is well the breaker costs almost nothing.",
      code: "try",
      active: ["breaker", "service"],
      packet: { edge: "breaker-svc", label: "fetch()" },
      calls: { breaker: "call()", service: "fetch()" },
    });
    s.mem("forecast", FRESH, "new");
    s.step({
      title: "Fresh forecast arrives",
      narrative: `The service answers **${FRESH}**. The failure count stays at 0.`,
      insight: "Every success resets the failure count.",
      code: "ok",
      active: ["breaker", "service"],
      packet: { edge: "breaker-svc", label: FRESH, tone: "success", reverse: true },
    });
    s.prop("cache", "forecast", FRESH, "success");
    s.step({
      title: "Keep a copy for bad days",
      narrative: "The breaker saves the fresh forecast, so it has something to show if the service ever goes down.",
      insight: "A good fallback is planned while things are still working.",
      code: "ok",
      active: ["breaker", "cache"],
      packet: { edge: "breaker-cache", label: "save", tone: "success" },
    });
    s.prop("app", "screen", FRESH, "success");
    s.step({
      title: "The screen updates",
      narrative: "You see the fresh forecast. Try **Service down** to see the breaker trip.",
      insight: "In good times the breaker is invisible.",
      code: "loop",
      active: ["app", "breaker"],
      packet: { edge: "app-breaker", label: FRESH, tone: "success", reverse: true },
    });
    return s.steps;
  }

  s.prop("breaker", "failures", "2 / 3", "warning");
  s.prop("app", "screen", `${SAVED} (saved)`, "warning");
  s.mem("failures", 2);
  s.step({
    title: "Calls 1 and 2 fail",
    narrative: `The weather service is down. Each failed call adds 1 to \`failures\`, and the app shows the saved **${SAVED}** instead of an error.`,
    insight: "Users get a slightly old answer instead of a broken screen.",
    code: "fallback",
    active: ["breaker", "service", "cache"],
    packet: { edge: "breaker-svc", label: "timeout ✗", tone: "danger", reverse: true },
    calls: { breaker: "call()", service: "fetch()" },
  });

  s.prop("breaker", "failures", "3 / 3", "danger");
  state(s, "OPEN");
  s.mem("failures", 3);
  s.mem("cool-down", "1 call");
  s.step({
    title: "Call 3 fails: the breaker trips",
    narrative: "Three failures in a row. The breaker flips to **OPEN**, just like a fuse blowing when something is wrong.",
    insight: "Tripping stops the app from hammering a service that is already struggling.",
    code: "trip",
    active: ["breaker", "service"],
    packet: { edge: "breaker-svc", label: "timeout ✗", tone: "danger", reverse: true },
  });

  s.step({
    title: "Call 4: OPEN answers instantly",
    narrative: `While OPEN, the breaker does **not** call the service at all. It returns the saved ${SAVED} straight away: no spinner, no waiting.`,
    insight: "Failing fast is kinder than making the user wait for a timeout that will surely come.",
    code: "open",
    active: ["breaker", "cache", "app"],
    packet: { edge: "breaker-cache", label: "read()", tone: "warning" },
    calls: { breaker: "call()", cache: "read()" },
  });

  state(s, "HALF_OPEN");
  s.mem("cool-down", "over");
  s.step({
    title: "Call 5: cool-down over, try once",
    narrative: "After the cool-down the breaker goes **HALF_OPEN** and lets exactly one test call through.",
    insight: "One careful test call checks for recovery without a flood of traffic.",
    code: "half",
    active: ["breaker", "service"],
    packet: { edge: "breaker-svc", label: "fetch() (test)", tone: "warning" },
    calls: { breaker: "call()", service: "fetch()" },
  });

  if (health === "recovers") {
    s.prop("service", "status", "up", "success");
    s.prop("breaker", "failures", "0 / 3", "success");
    state(s, "CLOSED");
    s.prop("cache", "forecast", FRESH, "success");
    s.mem("failures", 0);
    s.step({
      title: "It works: back to CLOSED",
      narrative: `The service is back and answers **${FRESH}**. The breaker closes, resets the count and saves the new forecast.`,
      insight: "Recovery is automatic: nobody had to restart anything.",
      code: "ok",
      active: ["breaker", "service", "cache"],
      packet: { edge: "breaker-svc", label: FRESH, tone: "success", reverse: true },
    });
    s.prop("app", "screen", FRESH, "success");
    s.step({
      title: "Fresh forecast on screen",
      narrative: "The app shows live weather again. From the user's side, it only ever saw a slightly old forecast for a moment.",
      insight: "The breaker turned an outage into a small, quiet hiccup.",
      code: "loop",
      active: ["app", "breaker"],
      packet: { edge: "app-breaker", label: FRESH, tone: "success", reverse: true },
    });
  } else {
    state(s, "OPEN");
    s.step({
      title: "Test call fails: OPEN again",
      narrative: "The service is still down, so the test call fails and the breaker goes straight back to **OPEN** for another cool-down.",
      insight: "One failed test is enough; the breaker does not risk a flood of calls.",
      code: "trip",
      active: ["breaker", "service"],
      packet: { edge: "breaker-svc", label: "timeout ✗", tone: "danger", reverse: true },
    });
    s.step({
      title: "The app stays fast",
      narrative: `The user keeps seeing the saved **${SAVED}** instantly, while the breaker keeps checking in the background now and then.`,
      insight: "A long outage costs the user freshness, not waiting time.",
      code: "open",
      active: ["app", "breaker", "cache"],
      packet: { edge: "app-breaker", label: `${SAVED} (saved)`, tone: "warning", reverse: true },
    });
  }
  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const health = readString(config, "health", HEALTH, "recovers");
  const s = new Scene();
  s.uml("user", 0, 0, { title: "You", stereotype: "client", icon: "message", props: [{ key: "waiting", value: "0 s" }] });
  s.uml("app", 0, 0, {
    title: "WeatherApp",
    stereotype: "god",
    icon: "phone",
    tone: "danger",
    props: [{ key: "screen", value: "loading…" }],
    methods: ["refresh()"],
  });
  s.uml("service", 0, 0, {
    title: "WeatherService",
    stereotype: "external",
    icon: "globe",
    props: [{ key: "status", value: health === "healthy" ? "up" : "down", tone: health === "healthy" ? "success" : "danger" }],
    methods: ["fetch()"],
  });
  s.edge("user-app", "user", "app", { variant: "chaos", label: "refresh" });
  s.edge("app-svc", "app", "service", { variant: "chaos", label: "fetch() every time" });

  s.step({
    title: "The app calls the service directly",
    narrative: "Every refresh calls `WeatherService.fetch()` straight away. No breaker, no saved forecast.",
    insight: "The app's speed is now tied to the service's worst day.",
    code: "call",
    active: ["app", "service"],
    packet: { edge: "app-svc", label: "fetch()", tone: "danger" },
  });
  s.prop("user", "waiting", "10 s", "warning");
  s.prop("app", "screen", "spinner…", "warning");
  s.step({
    title: "The service is down: wait 10 s",
    narrative: "Each failed call hangs until it times out (about 10 seconds). The user stares at a spinner.",
    insight: "A timeout is the slowest possible way to learn something is broken.",
    code: "wait",
    active: ["user", "app", "service"],
    packet: { edge: "app-svc", label: "timeout ✗", tone: "danger", reverse: true },
  });
  s.prop("user", "waiting", "30 s", "danger");
  s.mem("total wait", "30 s", "error");
  s.step({
    title: "Refresh, refresh, refresh",
    narrative: "The user keeps pulling to refresh. The app keeps calling the sick service, 10 more seconds each time.",
    insight: "Without a breaker, every user adds load to a service that is already struggling.",
    code: "loop",
    active: ["user", "app", "service"],
    packet: { edge: "user-app", label: "refresh again", tone: "danger" },
  });
  s.prop("app", "screen", "spinner… (30 s)", "danger");
  s.step({
    title: "30 seconds and nothing to show",
    narrative: "After three tries the user has waited **30 s** and still sees only a spinner, not even yesterday's forecast.",
    insight: "Most people close the app long before this; a breaker would have answered instantly.",
    code: "spinner",
    active: ["user", "app"],
  });
  return s.steps;
}

export const circuitBreaker: PatternDefinition = {
  id: "circuitBreaker",
  name: "Circuit Breaker",
  category: "distributed",
  tagline: "Trip like a home fuse; show the saved forecast instead of waiting",
  intent: "Put a breaker between your app and a service it calls. After a few failures the breaker trips and answers instantly with a fallback, then after a cool-down it tries once to see if the service is back.",
  defaultConfig: { health: "recovers" },
  controls: [
    {
      type: "select",
      key: "health",
      label: "Weather service",
      options: [
        { value: "healthy", label: "Healthy", icon: "activity" },
        { value: "recovers", label: "Down, then recovers", icon: "reset" },
        { value: "down", label: "Stays down", icon: "unplug" },
      ],
    },
  ],
  build,
  preview: { nodes: [[10, 30], [42, 30], [76, 16], [76, 46]], edges: [[0, 1], [1, 2], [1, 3]] },
  layout: "auto",
  snippets: () => import("./snippets/circuitBreaker"),
  anti: {
    title: "Call the service every time and wait",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Your app calls another service over the network that can go down, like a weather or maps API.",
      "Waiting for timeouts makes your own app slow or stuck when that service is sick.",
      "You have a reasonable fallback to show (a saved copy, a default, a friendly message).",
    ],
    avoidWhen: [
      "The call is local and fast (reading a file, a function in the same program): there is nothing to protect.",
      "There is no sensible fallback and the user must have fresh data: a clear error may be better.",
      "Failures are rare one-offs: a simple retry may be enough.",
    ],
    related: [
      { id: "retry", note: "Retry tries again after a failure; a breaker stops trying when failures keep happening. They work well together." },
      { id: "proxy", note: "A circuit breaker is a kind of Proxy that stands in front of a service and decides when to call it." },
      { id: "state", note: "CLOSED, OPEN and HALF_OPEN are a small State machine." },
    ],
  },
  interview: {
    pitch:
      "A circuit breaker sits between my app and a service that can fail. While things are fine it's **CLOSED** and calls go through. After 3 failures in a row it goes **OPEN** and answers at once with a **fallback**, here the last saved weather. After a cool-down it goes **HALF_OPEN** and lets one test call through. This keeps my app fast and gives the sick service time to recover.",
    followUps: [
      {
        level: "beginner",
        q: "What do the three states mean?",
        a: "**CLOSED**: normal, calls go through. **OPEN**: stop calling and use the fallback. **HALF_OPEN**: try one call to see if the service is back. It works like the fuse box at home, where *closed* means the power is on.",
      },
      {
        level: "beginner",
        q: "What does the user see when the breaker is open?",
        a: "Yesterday's saved forecast, straight away. Without a breaker, they'd watch a spinner for 10 seconds on every refresh, and then see nothing.",
      },
      {
        level: "experienced",
        q: "Retry vs circuit breaker: do you need both?",
        a: "They solve different problems. A **retry** helps with a short blip. A **breaker** helps when the service is really down, because more retries would only add load. Use them together: retry a few times, and count the failures in the breaker. When it's open, don't retry at all.",
      },
      {
        level: "experienced",
        q: "Which errors should count as failures?",
        a: "Timeouts, lost connections and server errors (5xx). **Not** a user's mistake, such as 404 or a wrong password, because the service is working fine then. If you count those, one bad client can open the breaker for everyone.",
      },
      {
        level: "senior",
        q: "How do you choose the threshold for a busy service?",
        a: "*3 in a row* works for a small app. With high traffic, use a **failure rate** over a time window, such as *over 50% of calls in the last 10 seconds*, with a minimum number of calls. Count **slow** calls too, because a slow service hurts more than one that fails fast. Tune it with real data.",
      },
      {
        level: "senior",
        q: "You run 50 servers. Should they share one breaker?",
        a: "Usually no. Let each server keep its own. It's simple, and a shared one adds another service that can fail. The price is that each server must find the problem itself. Do keep a **separate breaker per dependency**, or even per zone, so that one broken part doesn't block the healthy ones.",
      },
    ],
    tradeoffs: [
      "Users get fast answers, but they may be old. Decide what is acceptable for each feature.",
      "A sensitive breaker opens on small blips. A slow one lets users wait.",
      "More states mean more to test, so practise the OPEN case before it happens for real.",
    ],
    numbers: [
      "Common start values: open at 50% failures over at least 20 calls",
      "Cool-down before the test call: 5–60 s",
      "100 threads × 10 s timeout = only 10 requests/s when the service hangs",
    ],
  },
  refactor: [
    {
      title: "Put a breaker in the middle",
      narrative: "The app stops calling `WeatherService` directly. It calls `CircuitBreaker.call()`, which passes the call on while things are fine.",
      insight: "One place in the middle can now decide whether a call is worth making.",
      code: "try",
      cut: ["app-svc"],
      add: ["breaker"],
      wire: ["app-breaker", "breaker-svc"],
    },
    {
      title: "Keep a saved forecast",
      narrative: "Every good answer is saved. When a call fails, the breaker returns the saved one instead of an error.",
      insight: "A fallback turns a broken screen into a slightly old one.",
      code: "fallback",
      add: ["cache"],
      wire: ["breaker-cache"],
    },
    {
      title: "Trip after 3 failures and answer instantly",
      narrative: "Count failures; at 3 the breaker goes OPEN and skips the service completely, so nobody waits for a timeout.",
      insight: "Failing fast protects both the user and the sick service.",
      code: "open",
      cut: ["user"],
      add: ["app"],
    },
  ],
};
