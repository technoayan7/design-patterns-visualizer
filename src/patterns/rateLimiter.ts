import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const ALGOS = ["token", "fixed"] as const;
type Algo = (typeof ALGOS)[number];

function api(s: Scene, caption = "api server") {
  s.infra("api", 0, 0, {
    caption,
    title: "api.shop.com",
    icon: "server",
    status: "up",
    props: [{ key: "handled", value: "0" }],
    load: 0.1,
  });
}

function asha(s: Scene) {
  s.infra("asha", 0, 0, { caption: "user", title: "Asha", icon: "phone", props: [{ key: "sent", value: "0" }] });
}

function build(config: PatternConfig): SimStep[] {
  const algo: Algo = readString(config, "algo", ALGOS, "token");
  const bot = readBool(config, "bot");
  const s = new Scene();
  let handled = 0;

  asha(s);
  s.infra("limiter", 0, 0, {
    caption: "rate limiter",
    title: "Limiter",
    icon: "gauge",
    props: [
      { key: "rule", value: algo === "token" ? "5 tokens, +1 / s" : "5 per 5 s window" },
      { key: "key", value: "per user" },
    ],
  });
  s.infra("redis", 0, 0, {
    caption: "redis · counters",
    title: "Redis",
    icon: "database",
    props: [{ key: algo === "token" ? "bucket:asha" : "rl:asha:w0", value: algo === "token" ? "5 tokens" : "0" }],
  });
  api(s);
  s.edge("asha-limiter", "asha", "limiter");
  s.edge("limiter-redis", "limiter", "redis", { label: "per-user state" });
  s.edge("limiter-api", "limiter", "api");

  const allowed = (n: number) => {
    handled += n;
    s.prop("api", "handled", handled, "accent").patchInfra("api", { load: Math.min(0.6, 0.1 + handled * 0.05) });
  };
  const burst = Array.from({ length: 7 }, (_, i) => ({ edge: "asha-limiter", label: `req-${i + 1}`, delay: i * 0.12 }));
  const pass = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ edge: "limiter-api", label: `req-${from + i}`, delay: i * 0.15 }));

  if (algo === "token") {
    s.mem("bucket · asha", "●●●●● 5 / 5", "new");
    s.metric("tokens left", "5 / 5", { tone: "success", bar: 1 }).metric("429 sent", "0", { tone: "success" });
    s.step({
      title: "A bucket of 5 tokens per user",
      narrative: "Every user gets a bucket holding **5 tokens**. Each request costs one token, and the bucket refills by **1 token per second**.",
      insight: "The bucket allows short bursts (up to 5 at once) but caps the long-run rate at 1 per second.",
      code: "bucket",
      active: ["limiter", "redis"],
    });

    s.prop("asha", "sent", "7", "accent");
    s.step({
      title: "A burst of 7 requests",
      narrative: "Asha's app refreshes several screens at once: **7 requests** arrive within a few milliseconds.",
      insight: "Real traffic is bursty: apps, retries and scripts fire many requests together.",
      code: "burst",
      active: ["asha", "limiter"],
      packet: burst[0],
      traffic: burst.slice(1),
    });

    allowed(5);
    s.prop("redis", "bucket:asha", "0 tokens", "warning");
    s.mem("bucket · asha", "○○○○○ 0 / 5", "error");
    s.metric("tokens left", "0 / 5", { tone: "warning", bar: 0 });
    const five = pass(1, 5);
    s.step({
      title: "The first 5 each take a token",
      narrative: "Requests 1–5 each take a token and go through to the API. The bucket is now **empty**.",
      insight: "A full bucket lets a well-behaved user burst without waiting.",
      code: "take",
      active: ["limiter", "redis", "api"],
      packet: five[0],
      traffic: five.slice(1),
    });

    s.metric("429 sent", "2", { tone: "warning" });
    s.step({
      title: "Requests 6 and 7: 429 Too Many Requests",
      narrative: "No tokens left, so the limiter answers `429 Too Many Requests` with `Retry-After: 1`. The API never sees them.",
      insight: "Saying *slow down, try in 1 s* is far cheaper than letting the server drown.",
      code: "reject",
      active: ["asha", "limiter"],
      packet: { edge: "asha-limiter", label: "429 · Retry-After: 1", tone: "danger", reverse: true },
      traffic: [{ edge: "asha-limiter", label: "429 · Retry-After: 1", tone: "danger", reverse: true, delay: 0.3 }],
    });

    s.prop("redis", "bucket:asha", "3 tokens", "success");
    s.mem("bucket · asha", "●●●○○ 3 / 5 (3 s later)", "new");
    s.metric("tokens left", "3 / 5", { tone: "success", bar: 0.6 });
    s.step({
      title: "Tokens drip back, 1 per second",
      narrative: "Three seconds pass and **3 tokens** are back. Nothing runs on a timer: the limiter works out the refill from the time since the last request.",
      insight: "Storing just *tokens* and *last refill time* per user is enough to compute the bucket at any moment.",
      code: "refill",
      active: ["limiter", "redis"],
    });

    allowed(2);
    s.prop("asha", "sent", "9", "accent").prop("redis", "bucket:asha", "1 token", "accent");
    s.metric("tokens left", "1 / 5", { tone: "accent", bar: 0.2 });
    s.step({
      title: "Asha retries and gets through",
      narrative: "Her app waited for `Retry-After` and resends requests 6 and 7. Each takes a token and both succeed.",
      insight: "Good clients back off on 429 and retry later; the limit costs them a second, not an error screen.",
      code: "take",
      active: ["asha", "limiter", "api"],
      packet: { edge: "asha-limiter", label: "req-6 (retry)" },
      traffic: [
        { edge: "limiter-api", label: "req-6", delay: 0.5 },
        { edge: "limiter-api", label: "req-7", delay: 0.7 },
      ],
    });
  } else {
    s.mem("window", "0:00 – 0:05 · limit 5", "new");
    s.metric("allowed in window", "0 / 5", { tone: "success", bar: 0 }).metric("429 sent", "0", { tone: "success" });
    s.step({
      title: "A counter per user per window",
      narrative: "Fixed window: time is cut into **5-second windows**. Each user gets a counter per window, and the limit is **5**.",
      insight: "It's the simplest limiter there is: one number per user, reset by the clock.",
      code: "window",
      active: ["limiter", "redis"],
    });

    s.prop("asha", "sent", "7", "accent");
    s.step({
      title: "A burst of 7 requests",
      narrative: "Asha's app fires **7 requests** at 0:01.",
      insight: "Same burst as before, so you can compare the two algorithms.",
      code: "burst",
      active: ["asha", "limiter"],
      packet: burst[0],
      traffic: burst.slice(1),
    });

    allowed(5);
    s.prop("redis", "rl:asha:w0", "7", "warning");
    s.metric("allowed in window", "5 / 5", { tone: "warning", bar: 1 }).metric("429 sent", "2", { tone: "warning" });
    const five = pass(1, 5);
    s.step({
      title: "Count to 5, then refuse",
      narrative: "Each request adds 1 to the counter. Requests 1–5 pass; 6 and 7 push it to 7 and get `429` until the window ends.",
      insight: "Easy to build with Redis `INCR` and `EXPIRE`, and cheap: one number per user per window.",
      code: "count",
      active: ["limiter", "redis", "api"],
      packet: five[0],
      traffic: [...five.slice(1), { edge: "asha-limiter", label: "429", tone: "danger", reverse: true, delay: 0.9 }],
    });

    s.prop("redis", "rl:asha:w12", "5 (at 1:04.9)", "warning");
    s.mem("window", "1:00 – 1:05 · 5 requests at 1:04.9", "error");
    s.step({
      title: "The edge problem: 5 requests at 1:04.9",
      narrative: "Later, a script waits until the very **end** of a window and sends 5 requests at 1:04.9. The counter is at 5, so all are allowed.",
      insight: "The counter only knows *which* window a request is in, not how close together requests are.",
      code: "window",
      active: ["asha", "limiter", "redis"],
      packet: { edge: "asha-limiter", label: "5 × at 1:04.9", tone: "warning" },
      traffic: [{ edge: "limiter-api", label: "5 pass", tone: "warning", delay: 0.4 }],
    });

    allowed(10);
    s.prop("redis", "rl:asha:w13", "5 (at 1:05.0)", "danger");
    s.metric("allowed in 0.1 s", "10", { tone: "danger", bar: 1 });
    s.mem("window", "new window at 1:05 · counter back to 0", "new");
    s.step({
      title: "…and 5 more at 1:05.0",
      narrative: "At 1:05.0 a **new window** starts with a fresh counter, so 5 more pass. That's **10 requests in 0.1 s** from a limit of 5 per 5 s.",
      insight: "At window edges a fixed window lets through twice the limit; sliding windows or token buckets fix this.",
      code: "reset",
      active: ["limiter", "redis", "api"],
      packet: { edge: "asha-limiter", label: "5 × at 1:05.0", tone: "danger" },
      traffic: [{ edge: "limiter-api", label: "5 more pass", tone: "danger", delay: 0.4 }],
    });
  }

  if (bot) {
    s.infra("bot", 0, 0, { caption: "scraper", title: "Bot", icon: "zap", status: "busy", props: [{ key: "sent", value: "1,000 / s" }], tone: "danger" });
    s.infra("ravi", 0, 0, { caption: "user", title: "Ravi", icon: "phone", props: [{ key: "sent", value: "0" }] });
    s.edge("bot-limiter", "bot", "limiter");
    s.edge("ravi-limiter", "ravi", "limiter");
    s.prop("redis", "limit:bot", "used up · 995 refused", "danger");
    s.metric("429 sent", "995", { tone: "danger", bar: 1 });
    s.step({
      title: "A bot floods the API",
      narrative: "A scraper sends **1,000 requests a second**. Its own limit lets 5 through, then everything else gets `429`.",
      insight: "The flood stops at the limiter, so the API's load barely moves.",
      code: "perUser",
      active: ["bot", "limiter", "redis"],
      packet: { edge: "bot-limiter", label: "flood", tone: "danger" },
      traffic: [
        { edge: "bot-limiter", label: "flood", tone: "danger", delay: 0.15 },
        { edge: "bot-limiter", label: "flood", tone: "danger", delay: 0.3 },
        { edge: "bot-limiter", label: "429", tone: "danger", reverse: true, delay: 0.5 },
        { edge: "bot-limiter", label: "429", tone: "danger", reverse: true, delay: 0.65 },
      ],
    });

    allowed(1);
    s.prop("ravi", "sent", "1", "accent").prop("redis", "limit:ravi", algo === "token" ? "4 tokens left" : "1 of 5", "success");
    s.step({
      title: "Ravi doesn't even notice",
      narrative: "Ravi opens the app during the flood. He has **his own** limit, untouched by the bot, so his request passes.",
      insight: "Limiting per user (or per API key) punishes only the client that misbehaves.",
      code: "perUser",
      active: ["ravi", "limiter", "api"],
      packet: { edge: "ravi-limiter", label: "GET /home" },
      traffic: [
        { edge: "limiter-api", label: "GET /home", delay: 0.4 },
        { edge: "ravi-limiter", label: "200 OK", tone: "success", reverse: true, delay: 0.8 },
      ],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  asha(s);
  s.infra("bot", 0, 0, { caption: "scraper", title: "Bot", icon: "zap", props: [{ key: "sent", value: "0" }] });
  api(s, "the only door");
  s.edge("asha-api", "asha", "api");
  s.edge("bot-api", "bot", "api", { variant: "chaos" });

  s.metric("p95 latency", "60 ms", { tone: "success", bar: 0.05 }).metric("errors", "0", { tone: "success" });
  s.step({
    title: "Every request goes straight in",
    narrative: "There is no limit: any client can send as many requests as it likes, and the server tries to answer all of them.",
    insight: "Fine while everyone behaves, but the server's capacity is shared by all.",
    code: "open",
    active: ["asha", "bot", "api"],
    packet: { edge: "asha-api", label: "GET /home" },
  });

  s.prop("bot", "sent", "1,000 / s", "danger").patchInfra("bot", { status: "busy" });
  s.step({
    title: "A bot sends 1,000 requests a second",
    narrative: "A scraper (or a buggy retry loop) starts hammering the API. Nothing tells it to slow down.",
    insight: "One client can use up capacity meant for thousands.",
    code: "flood",
    active: ["bot", "api"],
    packet: { edge: "bot-api", label: "flood", tone: "danger" },
    traffic: [0.15, 0.3, 0.45, 0.6, 0.75].map((delay) => ({ edge: "bot-api", label: "flood", tone: "danger" as const, delay })),
  });

  s.patchInfra("api", { status: "busy", load: 0.98 });
  s.metric("p95 latency", "4.2 s", { tone: "danger", bar: 0.9 });
  s.step({
    title: "The server drowns",
    narrative: "CPU is pinned at 100% and the request queue keeps growing. Every answer now takes **seconds**.",
    insight: "Overload hurts everyone, not just the client causing it.",
    code: "overload",
    active: ["api"],
  });

  s.patchInfra("api", { status: "down", load: 0 });
  s.metric("errors", "100%", { tone: "danger", bar: 1 });
  s.step({
    title: "Every user gets errors",
    narrative: "The server falls over. Asha, who sent one request, gets `503 Service Unavailable`.",
    insight: "Without a limit, the worst client decides how everyone else's day goes.",
    code: "down",
    active: ["asha", "api"],
    packet: { edge: "asha-api", label: "503", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const rateLimiter: PatternDefinition = {
  id: "rateLimiter",
  name: "Rate Limiter",
  category: "traffic",
  tagline: "Each client gets a fair share; extra requests get a polite 429",
  intent: "Cap how many requests each user or API key can send per second, so one client can't overload the system for everyone.",
  controls: [
    {
      type: "select",
      key: "algo",
      label: "Algorithm",
      options: [
        { value: "token", label: "Token bucket", icon: "gauge" },
        { value: "fixed", label: "Fixed window", icon: "timer" },
      ],
    },
    { type: "toggle", key: "bot", label: "A bot floods the API", icon: "zap" },
  ],
  defaultConfig: { algo: "token", bot: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 40], [45, 40], [45, 80], [85, 40]],
    edges: [[0, 1], [1, 2], [1, 3]],
  },
  snippets: () => import("./snippets/rateLimiter"),
  anti: {
    title: "No limit at all",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "A **public API** or login page that bots, scrapers or buggy clients can hammer.",
      "Paid plans with quotas (100 requests/min free, 10,000 for pro).",
      "Protecting an expensive or fragile backend (a slow database, a third-party API that bills per call).",
    ],
    avoidWhen: [
      "Internal calls between your own services where **backpressure** or queues fit better.",
      "As your only defence against huge DDoS attacks: that needs network-level protection (a CDN or WAF) before your servers.",
    ],
    related: [
      { id: "apiGateway", note: "The gateway is the usual place to run the limiter, once for every service." },
      { id: "retry", note: "Clients that get 429 should retry with backoff and honour `Retry-After`." },
      { id: "circuitBreaker", note: "A limiter protects you from callers; a breaker protects you from a failing dependency." },
      { id: "cdn", note: "A CDN absorbs floods of static requests before they even reach the limiter." },
    ],
  },
  interview: {
    pitch:
      "A rate limiter caps how many requests each client (user, API key or IP) can make. I'd use a **token bucket** per client: a bucket of N tokens that refills at a steady rate, so short bursts are fine but the average rate is capped. Extra requests get **429 Too Many Requests** with a `Retry-After` header. With many gateway servers, the counters live in **Redis**, updated atomically.",
    followUps: [
      {
        level: "beginner",
        q: "What should the client see?",
        a: "`429 Too Many Requests`, a `Retry-After` header, and often `X-RateLimit-Limit` / `X-RateLimit-Remaining` so well-behaved clients can slow down before hitting the wall.",
      },
      {
        level: "beginner",
        q: "Why limit users at all?",
        a: "So one user or one broken script can't use up everything and make the service slow for the rest. It also slows down people who guess passwords, and it keeps costs under control.",
      },
      {
        level: "experienced",
        q: "Which algorithm would you choose?",
        a: "**Token bucket** for APIs: allows bursts, smooth average. **Fixed window** is simplest but lets 2× the limit through at window edges. **Sliding window log/counter** is more accurate at a bit more cost. **Leaky bucket** gives a perfectly steady output rate.",
      },
      {
        level: "experienced",
        q: "How do you rate limit across many servers?",
        a: "Keep the counters in a shared store like **Redis**. Use `INCR` + `EXPIRE` for windows, or a **Lua script** for token bucket so read-refill-take happens atomically and two servers can't both spend the last token.",
      },
      {
        level: "senior",
        q: "What if Redis is down?",
        a: "Decide up front: **fail open** (allow requests, risk overload) for most APIs, or **fail closed** (refuse) for sensitive actions like login attempts. A small local in-memory limit is a common fallback.",
      },
    ],
    tradeoffs: [
      "Accuracy vs cost: a sliding log is exact but stores every timestamp; a fixed window stores one number.",
      "Shared Redis counters are consistent across servers but add a network hop (~1 ms) to every request.",
      "Per-IP limits are easy but unfair behind offices and mobile networks where many users share one IP; per-user or per-key is fairer.",
    ],
    numbers: [
      "Redis: ~100k simple ops / s per instance, ~1 ms round trip",
      "Typical public API: 60–1,000 requests / min per key",
      "Login endpoints: ~5–10 attempts / min per account",
    ],
  },
  refactor: [
    {
      title: "Put a limiter in front of the API",
      narrative: "Every request now passes through the limiter before it reaches the server.",
      insight: "A single checkpoint is where you can say *no* cheaply.",
      code: "reject",
      cut: ["asha-api", "bot-api"],
      add: ["limiter"],
      wire: ["asha-limiter", "limiter-api"],
    },
    {
      title: "One bucket per user, in Redis",
      narrative: "Buckets are keyed by user and stored in Redis, so every limiter server sees the same numbers.",
      insight: "Per-user state means one client's flood can't use up anyone else's share.",
      code: "perUser",
      add: ["redis"],
      wire: ["limiter-redis"],
    },
    {
      title: "Refill tokens over time",
      narrative: "Each bucket regains 1 token per second, worked out from the time since the last request.",
      insight: "Bursts are allowed, but the long-run rate is capped.",
      code: "refill",
    },
    {
      title: "The bot gets bounced",
      narrative: "The bot spends its 5 tokens and every further request gets `429`. It no longer reaches the server at all.",
      insight: "The flood still arrives, but it's turned away at the door for the cost of one Redis call.",
      code: "take",
      cut: ["bot"],
    },
  ],
};
