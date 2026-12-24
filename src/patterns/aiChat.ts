import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function build(config: PatternConfig): SimStep[] {
  const spike = readBool(config, "spike");
  const long = readBool(config, "long");
  const crash = readBool(config, "crash");
  const s = new Scene();

  s.infra("browser", 0, 0, { caption: "web page", title: "Lina's browser", icon: "globe", props: [{ key: "sees", value: "—" }] });
  s.infra("api", 0, 0, { caption: "many copies", title: "Chat API", icon: "server", props: [{ key: "Lina, this hour", value: "11 of 40" }] });
  s.infra("db", 0, 0, { caption: "database", title: "All chats", icon: "database", props: [{ key: "chat 42", value: long ? "180 messages" : "6 messages" }] });
  s.infra("mod", 0, 0, { caption: "small, fast model", title: "Safety check", icon: "shield", props: [{ key: "last check", value: "—" }] });
  s.infra("gateway", 0, 0, { caption: "waiting line + planner", title: "Model gateway", icon: "signpost", props: [{ key: "waiting", value: "few" }] });
  s.infra("small", 0, 0, { caption: "cheap", title: "Small model", icon: "zap", props: [{ key: "gets", value: "easy ones" }] });
  s.infra("gpu1", 0, 0, { caption: "large model", title: "GPU server 1", icon: "cpu", status: "up", props: [{ key: "people", value: "180 of 200" }] });
  s.infra("gpu2", 0, 0, { caption: "large model", title: "GPU server 2", icon: "cpu", status: "up", props: [{ key: "people", value: "185 of 200" }] });
  s.edge("browser-api", "browser", "api", { label: "HTTPS" });
  s.edge("api-db", "api", "db", { label: "save" });
  s.edge("api-mod", "api", "mod", { label: "is it OK?" });
  s.edge("api-gateway", "api", "gateway", { label: "whole chat" });
  s.edge("gateway-small", "gateway", "small", { label: "easy" });
  s.edge("gateway-gpu1", "gateway", "gpu1", { label: "hard" });
  s.edge("gateway-gpu2", "gateway", "gpu2", { label: "hard" });

  s.metric("tokens per second", "1 million", { tone: "accent" }).metric("GPU servers", "105", { tone: "accent" });
  s.mem("messages", "100M a day ≈ 1,200/s, busiest hour ≈ 3,500/s", "value");
  s.mem("tokens", "3,500/s × 300 per answer = 1.05M/s", "value");
  s.mem("GPU servers", "1.05M ÷ 10,000 each = 105", "value");
  s.step({
    title: "First, how big is it?",
    narrative: "Say **3,500 questions a second** at the busiest hour, with 300 tokens (pieces of words) per answer. That's **1 million tokens a second**. If one GPU server writes 10,000, we need about **105**.",
    insight: "GPUs are the expensive part. Almost every choice in this design is about using them well.",
    code: "size",
    active: ["gateway", "gpu1", "gpu2"],
    traffic: [0, 0.2, 0.4, 0.6].map((delay, i) => ({ edge: i % 2 ? "gateway-gpu2" : "gateway-gpu1", label: "questions", delay })),
  });

  s.prop("api", "Lina, this hour", "12 of 40", "success");
  s.step({
    title: "Lina asks, and the API counts",
    narrative: "*“Plan two days in Porto.”* The API checks who she is and counts: her **12th** message this hour, and **40** are allowed.",
    insight: "Every answer costs real GPU time. Without a limit, one script could use up what thousands of people need.",
    code: "limit",
    active: ["browser", "api"],
    packet: { edge: "browser-api", label: "plan 2 days" },
  });

  s.prop("db", "chat 42", long ? "181 messages" : "7 messages", "success");
  s.mem("chat 42", long ? "181 messages ≈ 60,000 tokens" : "7 messages ≈ 2,000 tokens", "ref");
  s.step({
    title: "Save it, then load the chat",
    narrative: "Her message is **saved first**. Then the API loads the whole chat, because the model itself remembers nothing between two messages.",
    insight: "All memory lives in the database. So any API server and any GPU server can take the next message.",
    code: "store",
    active: ["api", "db"],
    packet: { edge: "api-db", label: "new message" },
    traffic: [{ edge: "api-db", label: "whole chat", tone: "success", reverse: true, delay: 0.7 }],
  });

  s.prop("mod", "last check", "OK", "success");
  s.step({
    title: "A quick safety check",
    narrative: "A small model looks at the message: is somebody asking for something harmful? This one is fine. The **answer** gets checked too, while it's being written.",
    insight: "A small model does this in a moment. It's cheaper to stop a bad request here than after a long answer.",
    code: "moderate",
    active: ["api", "mod"],
    packet: { edge: "api-mod", label: "is it OK?" },
    traffic: [{ edge: "api-mod", label: "yes", tone: "success", reverse: true, delay: 0.7 }],
  });

  if (long) {
    s.mem("sent to the model", "summary 1,000 + last messages 3,000 = 4,000 tokens", "new");
    s.step({
      title: "The chat got too long",
      narrative: "180 old messages are **60,000 tokens**, and the model would read them all again. So a small model writes a **summary**. Now 4,000 tokens are sent: the summary and the newest messages.",
      insight: "The model may forget a detail from last week. The full chat stays in the database, so nothing is really lost.",
      code: "shorten",
      active: ["api", "gateway", "small"],
      packet: { edge: "api-gateway", label: "60,000 tokens", tone: "warning" },
      traffic: [
        { edge: "gateway-small", label: "sum it up", delay: 0.4 },
        { edge: "gateway-small", label: "1,000 tokens", tone: "success", reverse: true, delay: 0.9 },
      ],
    });
  }

  s.step({
    title: "Easy or hard?",
    narrative: "The gateway picks a model. *“12 × 8?”* from someone else goes to the **small model**. Lina's travel plan goes to the **large** one.",
    insight: "Many questions are easy, and a small model costs a fraction. The price: sometimes it guesses wrong, so users can ask for the large one.",
    code: "route",
    active: ["api", "gateway", "small"],
    packet: { edge: "api-gateway", label: "two questions" },
    traffic: [
      { edge: "gateway-small", label: "12 × 8?", tone: "accent", delay: 0.6 },
      { edge: "gateway-small", label: "96", tone: "success", reverse: true, delay: 1 },
    ],
  });

  if (spike) {
    s.patchInfra("gpu1", { load: 1 }).patchInfra("gpu2", { load: 1 });
    s.prop("gpu1", "people", "200 of 200", "danger").prop("gpu2", "people", "200 of 200", "danger");
    s.prop("gateway", "waiting", "35,000", "danger");
    s.metric("wait for a seat", "10 s", { tone: "danger", bar: 0.8 });
    s.mem("the line", "7,000/s come, 3,500/s get done", "error");
    s.step({
      title: "Suddenly twice as many people",
      narrative: "A famous person posts about the app. **7,000** questions a second come, but the GPUs manage 3,500. After 10 seconds, **35,000** people are waiting.",
      insight: "A line is good for a short bump. If more come than leave, it only grows, and waiting alone won't fix it.",
      code: "batch",
      active: ["api", "gateway", "gpu1", "gpu2"],
      packet: { edge: "api-gateway", label: "7,000/s", tone: "danger" },
      traffic: [
        { edge: "api-gateway", label: "7,000/s", tone: "danger", delay: 0.4 },
        { edge: "gateway-gpu1", label: "full", tone: "warning", delay: 0.6 },
        { edge: "gateway-gpu2", label: "full", tone: "warning", delay: 0.8 },
      ],
    });
    s.prop("gateway", "waiting", "few", "success").prop("small", "gets", "easy + medium", "warning").prop("api", "Lina, this hour", "12 of 20", "warning");
    s.metric("wait for a seat", "under 1 s", { tone: "success", bar: 0.1 });
    s.mem("the line", "3,500/s to the small model, 3,500/s to the large one", "new");
    s.step({
      title: "Give a bit less, but to everyone",
      narrative: "Limits go down to **20** an hour, and only hard questions still get the large model. The line empties. New GPU servers join after **some minutes**.",
      insight: "A new GPU server must first load a huge model, so it's never there in seconds. You need a plan for the minutes in between.",
      code: "limit",
      active: ["api", "gateway", "small"],
      packet: { edge: "gateway-small", label: "easy + medium" },
      traffic: [
        { edge: "browser-api", label: "limit: 20", tone: "warning", reverse: true, delay: 0.6 },
      ],
    });
  }

  s.prop("gpu1", "people", spike ? "200 of 200" : "181 of 200", "accent");
  s.mem("GPU server 1", "200 people × 50 tokens/s = 10,000 tokens/s", "ref");
  s.step({
    title: "200 people share one GPU server",
    narrative: "Lina takes a free seat. In each round the server writes **one token for everybody** at once, 50 rounds a second. Whoever is finished gets up, and the next person sits down at once.",
    insight: "This is **continuous batching**. One person alone would use a tiny part of the GPU, and we'd need 21,000 servers instead of 105.",
    code: "batch",
    active: ["gateway", "gpu1"],
    packet: { edge: "gateway-gpu1", label: "Lina's chat" },
    traffic: [{ edge: "gateway-gpu1", label: "Omar is done", tone: "success", reverse: true, delay: 0.7 }],
  });

  s.prop("browser", "sees", "“Day 1: …”", "success");
  s.metric("first word after", "0.5 s", { tone: "success", bar: 0.08 }).metric("full answer", "6 s", { tone: "accent", bar: 1 });
  s.mem("answer so far", "“Day 1: walk through the old …”", "new");
  s.step({
    title: "The answer flows back, piece by piece",
    narrative: "Each token goes to the browser **right away**, over one open response. Lina starts reading after **half a second**. The full answer takes 6.",
    insight: "This is **server-sent events**: a normal HTTP answer that stays open. The model isn't faster, but nobody stares at an empty page.",
    code: "stream",
    active: ["browser", "api", "gateway", "gpu1"],
    packet: { edge: "gateway-gpu1", label: "Day", tone: "success", reverse: true },
    traffic: [
      { edge: "api-gateway", label: "Day", tone: "success", reverse: true, delay: 0.25 },
      { edge: "browser-api", label: "Day", tone: "success", reverse: true, delay: 0.5 },
      { edge: "gateway-gpu1", label: "1:", tone: "success", reverse: true, delay: 0.5 },
      { edge: "api-gateway", label: "1:", tone: "success", reverse: true, delay: 0.75 },
      { edge: "browser-api", label: "1:", tone: "success", reverse: true, delay: 1 },
    ],
  });

  if (crash) {
    s.patchInfra("gpu1", spike ? { status: "down", load: 0 } : { status: "down" });
    s.prop("gpu1", "people", "0", "danger").prop("browser", "sees", "120 of 300", "warning");
    s.mem("answer so far", "120 tokens, kept by the API", "ref");
    s.step({
      title: "The GPU server dies",
      narrative: "In the middle of a sentence, server 1 is **gone**, and about 200 answers stop. But the API has kept all **120 tokens** that it already passed on to Lina.",
      insight: "With many GPUs, one of them breaks all the time. Plan for it as a normal day.",
      code: "resume",
      active: ["browser", "api", "gateway", "gpu1"],
      packet: { edge: "gateway-gpu1", label: "no answer", tone: "danger", reverse: true },
    });
    s.prop("gpu2", "people", spike ? "200 of 200" : "186 of 200", "accent").prop("browser", "sees", "goes on", "success");
    s.metric("full answer", "7 s", { tone: "warning", bar: 1 });
    s.mem("answer so far", "120 tokens + the rest from server 2", "new");
    s.step({
      title: "Server 2 finishes the sentence",
      narrative: "The gateway sends the chat **and the 120 tokens** to server 2: *go on from here*. Lina sees a pause of about a **second**, then the text goes on.",
      insight: "Starting again would change the text she has already read. The other people from server 1 move too, about two to each of the 104 servers left.",
      code: "resume",
      active: ["browser", "api", "gateway", "gpu2"],
      packet: { edge: "gateway-gpu2", label: "chat + 120" },
      traffic: [
        { edge: "gateway-gpu2", label: "token 121", tone: "success", reverse: true, delay: 0.5 },
        { edge: "api-gateway", label: "token 121", tone: "success", reverse: true, delay: 0.75 },
        { edge: "browser-api", label: "token 121", tone: "success", reverse: true, delay: 1 },
      ],
    });
  }

  const gpu = crash ? "gpu2" : "gpu1";
  s.prop("browser", "sees", "full answer", "success").prop("db", "chat 42", long ? "182 messages" : "8 messages", "success");
  s.prop(gpu, "people", spike ? "199 of 200" : crash ? "185 of 200" : "180 of 200");
  s.mem("answer so far", "saved in chat 42", "ref");
  s.step({
    title: "Done, or stopped",
    narrative: "The finished answer is **saved**, and Lina's seat is free. If she presses **Stop**, the same happens at once: the GPU quits writing, and the text so far is kept.",
    insight: "Stop has to reach the GPU. If only the browser stops showing the text, you pay for words that nobody reads.",
    code: "save",
    active: ["browser", "api", "db", gpu],
    packet: { edge: "api-db", label: "the answer", tone: "success" },
    traffic: [
      { edge: "api-gateway", label: "seat is free", delay: 0.3 },
      { edge: "browser-api", label: "done", tone: "success", reverse: true, delay: 0.5 },
    ],
  });

  const before = long ? "4,300" : "2,300";
  s.metric("tokens to read", "30 of " + (long ? "4,330" : "2,330"), { tone: "success", bar: 0.03 });
  s.mem("already read", `${before} tokens, still on server ${crash ? 2 : 1}`, "ref").mem("new", "30 tokens", "new");
  s.step({
    title: "The next question is cheaper",
    narrative: `*“And with children?”* The chat starts exactly as before, and the server still has its notes on those **${before} tokens**. It only reads the **30 new ones**.`,
    insight: "This is **prompt caching**. It works only while the start stays the same, so put new text last and send the chat to the same server.",
    code: "cache",
    active: ["browser", "api", "gateway", gpu],
    packet: { edge: "browser-api", label: "with children?" },
    traffic: [
      { edge: "api-gateway", label: "chat + 30 new", delay: 0.4 },
      { edge: `gateway-${gpu}`, label: "same server", tone: "success", delay: 0.8 },
    ],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("browser", 0, 0, { caption: "web page", title: "Lina's browser", icon: "globe", props: [{ key: "sees", value: "—" }] });
  s.infra("others", 0, 0, { caption: "also asking", title: "19 other people", icon: "users", props: [{ key: "see", value: "—" }] });
  s.infra("api", 0, 0, { caption: "waits for the model", title: "One web server", icon: "server", status: "up", props: [{ key: "open requests", value: "1" }], load: 0.1 });
  s.infra("gpu1", 0, 0, { caption: "one person at a time", title: "One large model", icon: "cpu", status: "up", props: [{ key: "GPU in use", value: "a small part" }], load: 0.05 });
  s.edge("browser-api", "browser", "api", { label: "waits …", variant: "chaos" });
  s.edge("others-api", "others", "api", { label: "wait …", variant: "chaos" });
  s.edge("api-gpu1", "api", "gpu1", { label: "one by one", variant: "chaos" });

  s.prop("browser", "sees", "an empty page", "warning");
  s.metric("first word after", "6 s", { tone: "warning", bar: 0.1 });
  s.mem("answer", "300 tokens at 50/s = 6 s", "value");
  s.step({
    title: "Six seconds of nothing",
    narrative: "The server waits until the **whole answer** is ready. Lina looks at an empty page for **6 seconds** and wonders if it's broken.",
    insight: "The first word was ready after half a second. Nobody showed it to her.",
    code: "blank",
    active: ["browser", "api", "gpu1"],
    packet: { edge: "browser-api", label: "plan 2 days" },
    traffic: [
      { edge: "api-gpu1", label: "question", delay: 0.4 },
      { edge: "api-gpu1", label: "all 300 tokens", tone: "warning", reverse: true, delay: 1 },
    ],
  });

  s.prop("api", "open requests", "20", "warning").patchInfra("api", { load: 0.5 });
  s.prop("others", "see", "an empty page", "warning");
  s.mem("in line", "20 people, 6 s each", "error");
  s.step({
    title: "Twenty people, one chair",
    narrative: "20 people press Send in the same second. The model takes them **one by one**, while most of the GPU has nothing to do.",
    insight: "A GPU is built to do many things at once. Serving one person is like driving an empty bus.",
    code: "one",
    active: ["others", "api", "gpu1"],
    packet: { edge: "others-api", label: "19 questions", tone: "warning" },
    traffic: [{ edge: "api-gpu1", label: "just one", delay: 0.7 }],
  });

  s.metric("first word after", "60 s", { tone: "danger", bar: 1 });
  s.mem("person 10", "10 × 6 s = 60 s", "error");
  s.step({
    title: "Number ten waits a minute",
    narrative: "Each person waits for all the people before. The tenth gets an answer after **60 seconds**, and the twentieth would need 120.",
    insight: "Nobody is told about the line, and nothing keeps it short.",
    code: "pile",
    active: ["others", "api", "gpu1"],
    packet: { edge: "others-api", label: "still waiting", tone: "danger" },
  });

  s.prop("others", "see", "an error", "danger").prop("gpu1", "GPU in use", "for nobody", "danger");
  s.mem("given up", "10 of 20 people", "error");
  s.step({
    title: "Ten people get an error",
    narrative: "After 60 seconds the browser side **gives up**. The model doesn't know that. It goes on and writes ten answers for people who are gone.",
    insight: "There's no way to stop the model, so the most expensive machine works for nobody.",
    code: "timeout",
    active: ["others", "api", "gpu1"],
    packet: { edge: "others-api", label: "timed out", tone: "danger", reverse: true },
    traffic: [{ edge: "api-gpu1", label: "for nobody", tone: "danger", reverse: true, delay: 0.6 }],
  });

  s.patchInfra("api", { status: "down", load: 1 });
  s.prop("api", "open requests", "too many", "danger").prop("browser", "sees", "an error", "danger");
  s.metric("model is busy for", "180 s", { tone: "danger", bar: 1 });
  s.mem("work", "20 questions became 30: 30 × 6 s = 180 s", "error");
  s.step({
    title: "They all press Send again",
    narrative: "Ten more requests join the line, so 20 questions now cost **180 seconds**. More people come, and the one web server **falls over** with all open requests.",
    insight: "Slow answers create retries, and retries make it slower. That's how a busy hour becomes an outage.",
    code: "retry",
    active: ["browser", "others", "api"],
    packet: { edge: "others-api", label: "again!", tone: "danger" },
    traffic: [
      { edge: "others-api", label: "again!", tone: "danger", delay: 0.4 },
      { edge: "browser-api", label: "error", tone: "danger", reverse: true, delay: 0.8 },
    ],
  });
  return s.steps;
}

export const aiChat: PatternDefinition = {
  ...lessonInfo("aiChat"),
  intent: "Let many people share each expensive GPU, show every word as soon as it's written, and have a plan for busy hours and broken machines.",
  controls: [
    { type: "toggle", key: "spike", label: "Twice the visitors", icon: "trending" },
    { type: "toggle", key: "long", label: "A very long chat", icon: "message" },
    { type: "toggle", key: "crash", label: "A GPU server dies", icon: "unplug" },
  ],
  defaultConfig: { spike: false, long: false, crash: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/aiChat"),
  anti: { title: "One server, one model, no line", build: buildAnti },
  guide: {
    useWhen: [
      "You run **your own models** for many people, and GPUs are the biggest cost.",
      "Answers take seconds, so people should see the first words at once.",
      "Traffic goes up and down, and a new GPU server needs minutes to start.",
    ],
    avoidWhen: [
      "For a small app, call a **model provider's API**. They do the batching, the GPUs and most of the caching for you.",
      "Even then, keep these parts: saved chats, limits per user, streaming, a stop button and a safety check.",
      "If nobody is waiting, as with nightly reports, skip streaming and run the work as slower, cheaper batch jobs.",
    ],
    related: [
      { id: "llm", note: "What happens inside the GPU server: one token at a time." },
      { id: "rag", note: "The next feature people ask for: answers from their own documents." },
      { id: "realtime", note: "More about server-sent events, and when a WebSocket fits better." },
      { id: "rateLimiter", note: "How to count messages per user when there are many API servers." },
    ],
  },
  interview: {
    pitch:
      "The browser sends a message to a **chat API**. It checks the user's limit, saves the message, runs a safety check and loads the chat, because the model remembers nothing itself. A **gateway** picks a small or large model and finds a free place on a GPU server. That server writes for about 200 people at once, which is called **continuous batching**. Tokens stream back with **server-sent events**, so the first word shows after about half a second. GPUs cost the most, so I also cache the start of each chat, shorten long ones, and stop the GPU when the user presses Stop.",
    followUps: [
      {
        level: "beginner",
        q: "Why does the answer appear word by word?",
        a: "The model writes it that way, one token after the other. We could wait for the end, but that means seconds of an empty page. With streaming, people start to read after about half a second, although the full answer takes just as long.",
      },
      {
        level: "beginner",
        q: "How does the model remember what I said before?",
        a: "It doesn't. The app saves every message in a database and sends the earlier ones along with each new question. When a chat gets too long, older messages are replaced by a summary.",
      },
      {
        level: "experienced",
        q: "Server-sent events or WebSocket?",
        a: "Here the text flows one way, from server to browser, so **SSE** is enough. It's a normal HTTP response that stays open, so logins, proxies and load balancers work as usual. Make sure no proxy collects the pieces before it passes them on. I'd pick a WebSocket if both sides talk all the time, as in a voice chat.",
      },
      {
        level: "experienced",
        q: "What is continuous batching, and why not normal batches?",
        a: "In a normal batch everybody starts together, and the whole group waits for the longest answer. With continuous batching the group can change **after every token**: a finished person leaves and the next one joins. The GPU stays full, and short answers don't wait for long ones. The limit is GPU memory, because every running chat needs some of it.",
      },
      {
        level: "experienced",
        q: "How do you keep the cost under control?",
        a: "Limits per user, counted in tokens and not only in messages. A small model for easy questions. Prompt caching, a maximum answer length, summaries for long chats, and a Stop that really stops the GPU. I watch the cost per answer like any other number.",
      },
      {
        level: "senior",
        q: "Which server should get the next message of a chat?",
        a: "The one that still has the start of this chat in memory, because reading it again costs time. But if that server is full, waiting is worse than reading again. So the gateway **prefers** the same server and moves to another one when the line there is too long.",
      },
      {
        level: "senior",
        q: "Traffic doubles in one minute. What happens?",
        a: "New GPU servers need minutes, so they can't save the first ones. I keep some spare capacity and a **short** waiting line with a maximum length. Beyond that I lower limits, send more to the small model, and tell people honestly that it's busy. I scale on the length of the line and the time to the first token, because GPU use looks high even on a normal day.",
      },
    ],
    tradeoffs: [
      "More people per GPU is cheaper, but each of them gets words more slowly.",
      "A summary makes long chats cheap, but small details get lost.",
      "A small model saves money on easy questions and sometimes gets a hard one by mistake.",
      "Spare GPUs help at busy times and cost money at all other times.",
    ],
    numbers: [
      "100M messages a day ≈ 1,200/s, three times that at the busiest hour ≈ 3,500/s",
      "3,500/s × 300 tokens = 1.05M tokens/s ÷ 10,000 per server (for example) = 105 servers",
      "3,500/s × 6 s = 21,000 answers at once ÷ 105 servers = 200 people per server",
      "100M × 2 KB = 200 GB of text a day ≈ 73 TB a year, so text is the cheap part",
    ],
  },
  refactor: [
    {
      title: "Show each word at once",
      narrative: "Send every token to the browser as soon as it's written, and save the finished answer.",
      insight: "Fixes the empty page: the first word comes after half a second instead of 6.",
      code: "stream",
      cut: ["browser-api"],
      add: ["browser", "api", "db"],
      wire: ["browser-api", "api-db"],
    },
    {
      title: "Let 200 people share a GPU",
      narrative: "Put a gateway with a waiting line in front, and fill every free seat after each token.",
      insight: "Fixes “one by one”: the same machine now does 200 times the work.",
      code: "batch",
      cut: ["api-gpu1"],
      add: ["gateway", "gpu1", "gpu2"],
      wire: ["api-gateway", "gateway-gpu1", "gateway-gpu2"],
    },
    {
      title: "Check and count at the door",
      narrative: "Limit messages per user and run a quick safety check before any GPU works.",
      insight: "Fixes the flood of retries: too much is turned away early and politely.",
      code: "limit",
      cut: ["others"],
      add: ["mod"],
      wire: ["api-mod"],
    },
    {
      title: "Easy questions go to a small model",
      narrative: "The gateway looks at each question and picks the cheapest model that can do it well.",
      insight: "The large model keeps its seats for the questions that need it.",
      code: "route",
      add: ["small"],
      wire: ["gateway-small"],
    },
  ],
};
