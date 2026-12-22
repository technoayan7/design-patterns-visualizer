import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function build(config: PatternConfig): SimStep[] {
  const offline = readBool(config, "offline");
  const lostAck = readBool(config, "lostAck");
  const crash = readBool(config, "crash");
  const s = new Scene();

  s.infra("asha", 0, 0, { caption: "phone", title: "Asha", icon: "phone", props: [{ key: "“Hi Ben”", value: "—" }] });
  s.infra("ws1", 0, 0, {
    caption: "chat server",
    title: "chat-1",
    icon: "server",
    status: "up",
    props: [{ key: "connected", value: "Asha +50k" }],
    load: 0.3,
  });
  s.infra("sessions", 0, 0, {
    caption: "redis · who is where",
    title: "Sessions",
    icon: "zap",
    status: "up",
    props: [
      { key: "asha", value: "chat-1" },
      { key: "ben", value: "chat-2" },
    ],
  });
  s.infra("db", 0, 0, {
    caption: "database · source of truth",
    title: "Messages",
    icon: "database",
    status: "up",
    props: [{ key: "last in chat", value: "#6" }],
  });
  s.infra("ws2", 0, 0, {
    caption: "chat server",
    title: "chat-2",
    icon: "server",
    status: "up",
    props: [{ key: "connected", value: "Ben +50k" }],
    load: 0.3,
  });
  s.infra("push", 0, 0, { caption: "apple / google", title: "Push service", icon: "bell", props: [{ key: "sent", value: "0" }] });
  s.infra("ben", 0, 0, {
    caption: "phone",
    title: "Ben",
    icon: "phone",
    status: "up",
    props: [{ key: "newest seen", value: "#6" }],
  });
  s.edge("asha-ws1", "asha", "ws1", { label: "WebSocket" });
  s.edge("ws1-sessions", "ws1", "sessions", { label: "where is Ben?" });
  s.edge("ws1-db", "ws1", "db", { label: "save" });
  s.edge("ws1-ws2", "ws1", "ws2", { label: "forward" });
  s.edge("ws1-push", "ws1", "push", { label: "if offline" });
  s.edge("ws2-ben", "ws2", "ben", { label: "WebSocket" });
  s.edge("push-ben", "push", "ben", { label: "notification" });

  s.metric("delivery time", "—").metric("empty requests", "0", { tone: "success", bar: 0 });
  s.mem("asha", "→ chat-1", "ref").mem("ben", "→ chat-2", "ref");
  s.step({
    title: "Both phones stay connected",
    narrative: "Each phone keeps one **WebSocket** open: a connection that stays up, so the server can send something at any moment. Redis remembers **which server** holds whom.",
    insight: "With normal HTTP the phone must ask first. With a WebSocket the server can speak first.",
    code: "connect",
    active: ["asha", "ws1", "sessions", "ws2", "ben"],
  });

  if (offline) {
    s.patchInfra("ben", { status: "down" });
    s.prop("sessions", "ben", "offline", "warning").prop("ws2", "connected", "50k");
    s.mem("ben", "offline", "null");
    s.step({
      title: "Ben goes into a tunnel",
      narrative: "Ben's phone loses signal. Its connection closes, and Ben's entry disappears from the sessions list.",
      insight: "Phones send a small *I'm here* signal every 30 seconds or so. When it stops, the server knows they're gone.",
      code: "connect",
      active: ["ben", "ws2", "sessions"],
    });
  }

  s.prop("asha", "“Hi Ben”", "sending…", "warning");
  s.mem("message id", "a1 (made by Asha's phone)", "new");
  s.step({
    title: "Asha sends “Hi Ben”",
    narrative: "The phone gives the message its own id, **a1**, and sends it over the open connection.",
    insight: "The phone picks the id *before* sending, so if it has to send again, the server can recognise the repeat.",
    code: "send",
    active: ["asha", "ws1"],
    packet: { edge: "asha-ws1", label: "a1: Hi Ben" },
  });

  s.prop("db", "last in chat", "#7", "accent");
  s.mem("chat asha-ben", "#7 Hi Ben", "new");
  s.step({
    title: "Save first, and number it",
    narrative: "Before anything else, the server saves the message. It becomes **#7** in this chat.",
    insight: "The number sets the order. Phone clocks can be wrong, so never sort messages by phone time.",
    code: "save",
    active: ["ws1", "db"],
    packet: { edge: "ws1-db", label: "#7 Hi Ben", tone: "success" },
  });

  if (lostAck) {
    s.step({
      title: "The “saved” reply gets lost",
      narrative: "The server answers *saved*, but Asha's signal drops at that moment. The phone still shows *sending…*",
      insight: "The phone can't tell whether the message was lost or only the reply.",
      code: "ack",
      active: ["asha", "ws1"],
      packet: { edge: "asha-ws1", label: "saved ✗ lost", tone: "danger", reverse: true },
    });
    s.step({
      title: "Send again, save once",
      narrative: "The phone reconnects and sends **a1** again. The server finds that a1 is already saved as #7, so it doesn't save a second copy.",
      insight: "This is an idempotency key for chat: retry as often as you like, Ben sees one message.",
      code: "dedupe",
      active: ["asha", "ws1", "db"],
      packet: { edge: "asha-ws1", label: "a1 again", tone: "warning" },
      traffic: [{ edge: "ws1-db", label: "a1 = #7 already", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  s.prop("asha", "“Hi Ben”", "✓ sent", "accent");
  s.step({
    title: "One tick: it's saved",
    narrative: "The server tells Asha's phone that the message is safe. The phone shows **one tick ✓**.",
    insight: "One tick means *we have it*. Even if a server crashes now, the message is not lost.",
    code: "ack",
    active: ["asha", "ws1"],
    packet: { edge: "asha-ws1", label: "✓ saved as #7", tone: "success", reverse: true },
  });

  s.step({
    title: "Where is Ben?",
    narrative: offline
      ? "chat-1 asks Redis which server holds Ben. The answer: **none**, because Ben is offline."
      : "chat-1 asks Redis which server holds Ben's connection. The answer: **chat-2**.",
    insight: "Millions of open connections don't fit on one server, so you need a list of who is connected where.",
    code: "lookup",
    active: ["ws1", "sessions"],
    packet: { edge: "ws1-sessions", label: "ben?" },
    traffic: [{ edge: "ws1-sessions", label: offline ? "offline" : "chat-2", tone: offline ? "warning" : "success", reverse: true, delay: 0.6 }],
  });

  if (offline) {
    s.prop("push", "sent", "1", "accent");
    s.step({
      title: "Send a push notification",
      narrative: "chat-1 asks Apple's or Google's push service to notify Ben. The phone gets it as soon as it has signal again.",
      insight: "The push is only a hint to open the app. The real message is waiting in the database.",
      code: "push",
      active: ["ws1", "push", "ben"],
      packet: { edge: "ws1-push", label: "notify Ben" },
      traffic: [{ edge: "push-ben", label: "Asha: Hi Ben", tone: "warning", delay: 0.6 }],
    });

    s.patchInfra("ben", { status: "up" });
    s.prop("sessions", "ben", "chat-2", "success").prop("ws2", "connected", "Ben +50k");
    s.mem("ben", "→ chat-2", "ref");
  } else {
    if (crash) {
      s.patchInfra("ws2", { status: "down", load: 0 });
      s.prop("ws2", "connected", "0", "danger").prop("sessions", "ben", "offline", "warning");
      s.mem("ben", "connection lost", "error");
      s.step({
        title: "chat-2 crashes",
        narrative: "Ben's server dies before it can pass the message on. Every phone connected to it is cut off.",
        insight: "Nothing is lost: the message was saved **before** anyone tried to deliver it.",
        code: "forward",
        active: ["ws1", "ws2"],
        packet: { edge: "ws1-ws2", label: "#7 ✗", tone: "danger" },
      });
      s.patchInfra("ws2", { status: "up", title: "chat-3", load: 0.35 });
      s.prop("ws2", "connected", "Ben +50k", "success").prop("sessions", "ben", "chat-3", "success");
      s.mem("ben", "→ chat-3", "new");
    } else {
      s.step({
        title: "Hand it to Ben's server",
        narrative: "chat-1 forwards the message straight to chat-2, the server that holds Ben's connection.",
        insight: "Only one server gets it. Sending every message to every server would waste most of the work.",
        code: "forward",
        active: ["ws1", "ws2"],
        packet: { edge: "ws1-ws2", label: "#7 Hi Ben" },
      });
    }
  }

  if (offline || crash) {
    const server = crash && !offline ? "chat-3" : "chat-2";
    s.prop("ben", "newest seen", "#7", "success");
    s.metric("delivery time", "on reconnect", { tone: "warning", bar: 0.6 });
    s.step({
      title: "Ben reconnects and catches up",
      narrative: `Ben's phone connects to **${server}** and says: *the last message I have is #6*. The server sends everything after that: **#7**.`,
      insight: "One question, *what's after #6?*, covers tunnels, crashes and new phones.",
      code: "sync",
      active: ["ws2", "ben"],
      packet: { edge: "ws2-ben", label: "I have #6", reverse: true },
      traffic: [{ edge: "ws2-ben", label: "#7 Hi Ben", tone: "success", delay: 0.6 }],
    });
  } else {
    s.prop("ben", "newest seen", "#7", "success");
    s.metric("delivery time", "80 ms", { tone: "success", bar: 0.05 });
    s.step({
      title: "It appears on Ben's phone",
      narrative: "chat-2 sends the message down Ben's open connection. The whole trip took about **80 ms**.",
      insight: "Ben's phone never had to ask. The message simply arrived.",
      code: "deliver",
      active: ["ws2", "ben"],
      packet: { edge: "ws2-ben", label: "#7 Hi Ben", tone: "success" },
    });
  }

  s.prop("asha", "“Hi Ben”", "✓✓ delivered", "success");
  s.step({
    title: "Two ticks: Ben has it",
    narrative: "Ben's phone confirms #7, and the confirmation travels back the same way. Asha sees **two ticks ✓✓**.",
    insight: "Ticks are just tiny messages going the other way. Blue *read* ticks work the same.",
    code: "delivered",
    active: ["ben", "ws2", "ws1", "asha"],
    packet: { edge: "ws2-ben", label: "got #7", tone: "success", reverse: true },
    traffic: [
      { edge: "ws1-ws2", label: "got #7", tone: "success", reverse: true, delay: 0.4 },
      { edge: "asha-ws1", label: "✓✓", tone: "success", reverse: true, delay: 0.8 },
    ],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("asha", 0, 0, { caption: "phone", title: "Asha", icon: "phone", props: [{ key: "“Hi Ben”", value: "—" }] });
  s.infra("ws1", 0, 0, { caption: "one web server", title: "Chat API", icon: "server", status: "up", props: [{ key: "requests", value: "0" }], load: 0.1 });
  s.infra("db", 0, 0, { caption: "database", title: "Messages", icon: "database", status: "up", props: [{ key: "queries", value: "0" }], load: 0.1 });
  s.infra("ben", 0, 0, { caption: "phone", title: "Ben", icon: "phone", props: [{ key: "newest seen", value: "#6" }] });
  s.edge("asha-ws1", "asha", "ws1", { label: "POST /messages" });
  s.edge("ws1-db", "ws1", "db", { label: "SQL" });
  s.edge("ben-poll", "ws1", "ben", { label: "anything new?", variant: "chaos" });
  s.metric("delivery time", "—").metric("empty requests", "0", { bar: 0 });

  s.prop("ben", "asks every", "5 s");
  s.step({
    title: "Ben's phone keeps asking",
    narrative: "The server can't contact Ben's phone, so the phone asks **every 5 seconds**: *anything new?* This is called **polling**.",
    insight: "It's the simplest way to build chat, and it does work for a small app.",
    code: "poll",
    active: ["ben", "ws1"],
    packet: { edge: "ben-poll", label: "anything new?", reverse: true },
    traffic: [{ edge: "ben-poll", label: "no", tone: "warning", delay: 0.6 }],
  });

  s.prop("ws1", "requests", "3", "warning").prop("db", "queries", "3", "warning");
  s.metric("empty requests", "3 of 3", { tone: "warning", bar: 1 });
  s.step({
    title: "Mostly, the answer is no",
    narrative: "Three questions, three times *no*. Each one still costs a request and a database query.",
    insight: "People are quiet most of the time, so almost all of this work is wasted.",
    code: "empty",
    active: ["ben", "ws1", "db"],
    packet: { edge: "ben-poll", label: "anything new?", reverse: true },
    traffic: [
      { edge: "ws1-db", label: "SELECT", delay: 0.3 },
      { edge: "ben-poll", label: "no", tone: "warning", delay: 0.7 },
    ],
  });

  s.prop("asha", "“Hi Ben”", "sent?", "warning").prop("ben", "newest seen", "#7");
  s.metric("delivery time", "up to 5 s", { tone: "warning", bar: 0.6 });
  s.step({
    title: "Asha's message has to wait",
    narrative: "Asha sends “Hi Ben”. It sits in the database until Ben's phone asks again, up to **5 seconds** later.",
    insight: "Asking more often makes it faster but wastes even more requests.",
    code: "late",
    active: ["asha", "ws1", "db"],
    packet: { edge: "asha-ws1", label: "Hi Ben" },
    traffic: [{ edge: "ws1-db", label: "INSERT", delay: 0.5 }],
  });

  s.patchInfra("ws1", { status: "busy", load: 1 }).patchInfra("db", { status: "busy", load: 1 });
  s.prop("ws1", "requests", "200,000 / s", "danger").prop("db", "queries", "200,000 / s", "danger");
  s.metric("empty requests", "99%", { tone: "danger", bar: 0.99 });
  s.mem("server", "busy saying “no”", "error");
  s.step({
    title: "A million phones asking",
    narrative: "With one million phones online, that's **200,000 requests every second**, and nearly all of them are answered with *no*.",
    insight: "The load depends on how many people are online, not on how many messages they send.",
    code: "flood",
    active: ["ben", "ws1", "db"],
    packet: { edge: "ben-poll", label: "anything new?", tone: "danger", reverse: true },
    traffic: [
      { edge: "ben-poll", label: "anything new?", tone: "danger", reverse: true, delay: 0.2 },
      { edge: "ben-poll", label: "anything new?", tone: "danger", reverse: true, delay: 0.4 },
      { edge: "ws1-db", label: "SELECT", tone: "danger", delay: 0.5 },
      { edge: "ws1-db", label: "SELECT", tone: "danger", delay: 0.7 },
    ],
  });
  return s.steps;
}

export const chatSystem: PatternDefinition = {
  id: "chatSystem",
  name: "Design a Chat App",
  category: "caseStudies",
  tagline: "WhatsApp: instant delivery, ticks, offline catch-up",
  intent: "Deliver messages in a blink when both people are online, and never lose one when they aren't.",
  controls: [
    { type: "toggle", key: "offline", label: "Ben is offline", icon: "unplug" },
    { type: "toggle", key: "lostAck", label: "“Saved” reply gets lost", icon: "reset" },
    { type: "toggle", key: "crash", label: "Ben's server crashes", icon: "power" },
  ],
  defaultConfig: { offline: false, lostAck: false, crash: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 48], [34, 48], [62, 10], [62, 36], [62, 62], [62, 88], [90, 75]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [1, 5], [4, 6], [5, 6]],
  },
  snippets: () => import("./snippets/chatSystem"),
  anti: {
    title: "Phones keep asking “anything new?”",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "The interviewer asks for **WhatsApp, Messenger or Slack**.",
      "The server must reach the user **at any moment**: chat, live scores, multiplayer games, shared editing.",
      "Messages must survive lost signal, crashes and switched-off phones.",
    ],
    avoidWhen: [
      "Updates are rare or can wait: a normal request every minute is much simpler to run.",
      "Data flows only from server to client: Server-Sent Events do that with plain HTTP.",
      "Chat is a small feature of your product: use a hosted chat service before building all this.",
    ],
    related: [
      { id: "mediator", note: "The chat server is a Mediator: people never connect to each other directly." },
      { id: "idempotency", note: "The message id made by the phone is an idempotency key, so resending is safe." },
      { id: "pubSub", note: "Group chats use pub/sub: one message, delivered to every member's server." },
      { id: "sharding", note: "Messages are sharded by chat id, so one chat's history stays together and in order." },
    ],
  },
  interview: {
    pitch:
      "Each phone keeps a **WebSocket** open to one of many chat servers, and Redis records who is connected where. A message is **saved first** and gets a number in its chat; then the sender sees one tick. The server looks up the receiver and forwards the message to that person's server, or sends a push notification if they're offline. After any gap, the phone asks for *everything after the last number I have*.",
    followUps: [
      {
        level: "beginner",
        q: "Why use a WebSocket instead of asking the server every few seconds?",
        a: "Asking again and again (**polling**) is slow and wasteful, since the answer is usually *nothing new*. A **WebSocket** stays open, so the server can push a message the moment it arrives.",
      },
      {
        level: "experienced",
        q: "How do you keep messages in order?",
        a: "Number them **per chat** on the server, not with phone clocks. Only messages in the same chat need an order, so each chat can live on one shard with its own counter.",
      },
      {
        level: "experienced",
        q: "How do you make sure nothing is lost or shown twice?",
        a: "Save before confirming, and let the phone resend until it gets the tick. Repeats carry the same message id, so the server skips them. That gives at-least-once delivery without visible duplicates.",
      },
      {
        level: "experienced",
        q: "How do group chats work?",
        a: "Save the message once, then forward it to the servers of all online members. For very large groups, members fetch the messages when they open the chat instead.",
      },
      {
        level: "senior",
        q: "How do you deploy a new version with millions of open connections?",
        a: "Drain servers one by one: stop taking new connections and ask phones to reconnect after a **random delay**. Otherwise they all reconnect at the same second.",
      },
    ],
    tradeoffs: [
      "WebSockets are instant, but servers now remember who is connected, which makes deploys and load balancing harder.",
      "Saving before delivering adds a few milliseconds and means messages survive a crash.",
      "Online status is only roughly right: after a lost signal, someone looks online until the timeout.",
    ],
    numbers: [
      "50,000–100,000 open connections per server is a safe estimate",
      "10 million people online ÷ 50,000 = 200 chat servers",
      "1 billion messages a day ≈ 12,000 per second on average",
    ],
  },
  refactor: [
    {
      title: "Keep a connection open",
      narrative: "Replace polling with one WebSocket per phone. The server can now send a message the moment it arrives.",
      insight: "Fixes the wasted requests: when nobody is writing, almost nothing is sent.",
      code: "connect",
      cut: ["ben-poll"],
      add: ["asha", "ws1", "ws2", "ben"],
      wire: ["asha-ws1", "ws2-ben"],
    },
    {
      title: "Remember who is on which server",
      narrative: "One server can't hold every phone. Keep a small list in Redis and forward each message to the right server.",
      insight: "Fixes the size limit: add servers freely, and any of them can find Ben.",
      code: "lookup",
      add: ["sessions"],
      wire: ["ws1-sessions", "ws1-ws2"],
    },
    {
      title: "Save first, then deliver",
      narrative: "Every message gets a number and is stored before the sender sees a tick.",
      insight: "Fixes lost messages: a phone that was away just asks for everything after its last number.",
      code: "save",
      add: ["db"],
      wire: ["ws1-db"],
    },
    {
      title: "Notify phones that are offline",
      narrative: "If Ben has no open connection, use Apple's or Google's push service.",
      insight: "Apps in the background can't keep a connection open. Push is the only way to reach them.",
      code: "push",
      add: ["push"],
      wire: ["ws1-push", "push-ben"],
    },
  ],
};
