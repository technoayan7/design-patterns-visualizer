import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const KINDS = {
  ws: {
    name: "WebSocket",
    open: "The phone asks once over HTTP: *can we keep this line open?* The server agrees, and the line becomes a **WebSocket**. Now both sides can send at any time.",
    openLabel: "Upgrade: websocket",
    openAnswer: "101, line is open",
    pushInsight: "The message is tiny, because the line is already open. No address, no cookies, no new handshake.",
    title: "The phone can talk back",
    text: "Maya taps a cheer. It goes back over the **same** open line. No new request is needed.",
    insight: "Both directions on one line: that's what a WebSocket is for. Chats and games need it.",
    label: "cheer",
    answer: "",
    tag: "send",
  },
  sse: {
    name: "Server-Sent Events",
    open: "The phone sends one normal request, and the server **never finishes** the answer. It adds a line each time there is news. This is called SSE.",
    openLabel: "GET /live",
    openAnswer: "200, more to come",
    pushInsight: "It's plain HTTP, so it works with the tools you have. The browser even reconnects by itself.",
    title: "To talk back, send a normal request",
    text: "SSE goes **one way**: from the server to the phone. When Maya taps a cheer, the phone sends an ordinary POST.",
    insight: "For scores, prices and progress bars, one way is all you need. Then SSE is the simpler choice.",
    label: "POST cheer",
    answer: "OK",
    tag: "send",
  },
  long: {
    name: "Long polling",
    open: "The phone asks *anything new?* and the server **doesn't answer yet**. It holds the request until there is news, for up to 30 seconds.",
    openLabel: "anything new?",
    openAnswer: "",
    pushInsight: "The phone hears it at once, and almost no request is wasted. Every old browser can do this.",
    title: "Then the phone asks again",
    text: "The answer ends the request. So the phone must send a **new** one right away, and wait again.",
    insight: "Between two requests there's a small gap. The phone sends the number of the last news it saw, so it misses nothing.",
    label: "anything after 7?",
    answer: "",
    tag: "again",
  },
} as const;

function phones(s: Scene) {
  s.infra("p1", 0, 0, { caption: "phone", title: "Maya", icon: "phone", props: [{ key: "score", value: "1 : 0" }] });
  s.infra("p2", 0, 0, { caption: "phone", title: "Leo", icon: "phone", props: [{ key: "score", value: "1 : 0" }] });
}

function build(config: PatternConfig): SimStep[] {
  const kind = KINDS[readString(config, "kind", ["ws", "sse", "long"], "ws")];
  const drop = readBool(config, "drop");
  const s = new Scene();
  phones(s);
  s.infra("score", 0, 0, { caption: "service", title: "Score service", icon: "activity", status: "up", props: [{ key: "score", value: "1 : 0" }] });
  s.metric("requests a second", "0", { tone: "success" });
  s.step({
    title: "A live match",
    narrative: "100,000 people follow a football match on their phones. A goal should show up **at once**. But normally a server can only answer. It can't call you.",
    insight: "Ask first: how fast must it be? And does the phone only listen, or does it talk too?",
    code: "news",
    active: ["p1", "p2", "score"],
  });

  s.infra("l1", 0, 0, { caption: "live server", title: "Live 1", icon: "radio", status: "up", props: [{ key: "open lines", value: "0" }], load: 0.1 });
  s.infra("l2", 0, 0, { caption: "live server", title: "Live 2", icon: "radio", status: "up", props: [{ key: "open lines", value: "0" }], load: 0.1 });
  s.edge("p1-l1", "p1", "l1", { label: "open line" }).edge("p2-l2", "p2", "l2", { label: "open line" });
  s.prop("p1", "line", "open", "success");
  s.mem("way to hear news", kind.name, "ref");
  s.step({
    title: `Open a line: ${kind.name}`,
    narrative: kind.open,
    insight: "The idea is the same in all three ways: the **line stays open**, so the server can speak first.",
    code: "open",
    active: ["p1", "l1"],
    packet: { edge: "p1-l1", label: kind.openLabel },
    traffic: kind.openAnswer ? [{ edge: "p1-l1", label: kind.openAnswer, tone: "success", reverse: true, delay: 0.6 }] : [],
  });

  s.prop("p2", "line", "open", "success");
  s.prop("l1", "open lines", "Maya + 49,999", "accent").prop("l2", "open lines", "Leo + 49,999", "accent");
  s.patchInfra("l1", { load: 0.5 }).patchInfra("l2", { load: 0.5 });
  s.metric("open lines", "100,000");
  s.step({
    title: "Each server remembers its lines",
    narrative: "One server can't hold everyone, so there are more. Each keeps a list of **its own** open lines. Maya is on Live 1, and Leo is on Live 2.",
    insight: "A quiet line costs almost no CPU, only a little memory. But the server now remembers something, so you can't just switch it off.",
    code: "keep",
    active: ["l1", "l2", "p1", "p2"],
    packet: { edge: "p2-l2", label: kind.openLabel },
  });

  s.infra("bus", 0, 0, { caption: "Redis pub/sub", title: "Message bus", icon: "split", status: "up", props: [{ key: "channel", value: "match 12" }] });
  s.edge("score-bus", "score", "bus", { label: "publish" }).edge("bus-l1", "bus", "l1", { label: "listens" }).edge("bus-l2", "bus", "l2", { label: "listens" });
  s.prop("score", "score", "2 : 0", "accent");
  s.mem("message 7", "goal! 2 : 0", "new");
  s.step({
    title: "Goal! Say it once",
    narrative: "The score service doesn't know who is on which server. It publishes **one** message to a bus. All live servers listen there.",
    insight: "Without the bus, a goal would reach only the phones on one server. Interviewers wait for this point.",
    code: "publish",
    active: ["score", "bus"],
    packet: { edge: "score-bus", label: "goal 2 : 0" },
  });

  s.prop("p1", "score", "2 : 0", "success").prop("p2", "score", "2 : 0", "success");
  s.step({
    title: "Every phone hears it",
    narrative: `Each live server goes through its list and sends the goal down every line. It takes **less than a second**${kind.name === "Long polling" ? ", as the answer to the waiting request" : ""}.`,
    insight: kind.pushInsight,
    code: "push",
    active: ["bus", "l1", "l2", "p1", "p2"],
    packet: { edge: "bus-l1", label: "goal" },
    traffic: [
      { edge: "bus-l2", label: "goal" },
      { edge: "p1-l1", label: "2 : 0", tone: "success", reverse: true, delay: 0.6 },
      { edge: "p2-l2", label: "2 : 0", tone: "success", reverse: true, delay: 0.6 },
    ],
  });

  s.step({
    title: kind.title,
    narrative: kind.text,
    insight: kind.insight,
    code: kind.tag,
    active: ["p1", "l1"],
    packet: { edge: "p1-l1", label: kind.label },
    traffic: kind.answer ? [{ edge: "p1-l1", label: kind.answer, tone: "success", reverse: true, delay: 0.6 }] : [],
  });

  s.mem("ping", "every 30 seconds", "ref");
  s.step({
    title: "Is anybody still there?",
    narrative: "A phone in a tunnel can't say goodbye. So the server sends a small **ping** every 30 seconds. No answer? It closes the line.",
    insight: "Pings also keep the line alive: many routers cut a connection that is silent for too long.",
    code: "ping",
    active: ["l1", "p1"],
    packet: { edge: "p1-l1", label: "ping", reverse: true },
    traffic: [{ edge: "p1-l1", label: "pong", tone: "success", delay: 0.6 }],
  });

  if (drop) {
    s.prop("p1", "line", "lost", "danger");
    s.prop("score", "score", "3 : 0", "accent");
    s.mem("message 8", "goal! 3 : 0", "new");
    s.step({
      title: "Maya's train enters a tunnel",
      narrative: "The line breaks. While she's away, there is another goal: message **8**. Leo sees it, and Maya doesn't.",
      insight: "Lines break all the time on phones. Plan for it from the start.",
      code: "keep",
      active: ["p1", "l1", "score"],
      packet: { edge: "p1-l1", label: "lost", tone: "danger", reverse: true },
    });
    s.prop("p1", "line", "open", "success").prop("p1", "score", "3 : 0", "success").prop("p2", "score", "3 : 0", "success");
    s.step({
      title: "\"The last one I saw was 7\"",
      narrative: "The phone connects again and sends the **number** of the last message it saw. The server sends everything after it: number 8.",
      insight: "Wait a slightly random time before you reconnect. If a server dies, 50,000 phones should not come back in the same second.",
      code: "resume",
      active: ["p1", "l1"],
      packet: { edge: "p1-l1", label: "last seen: 7" },
      traffic: [{ edge: "p1-l1", label: "8: goal 3 : 0", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  s.metric("requests a second", "almost 0", { tone: "success" });
  s.mem("talks both ways", "WebSocket", "ref").mem("only listens", "SSE", "ref").mem("a minute late is fine", "polling", "ref");
  s.step({
    title: "So which one do you pick?",
    narrative: "Both sides talk a lot: **WebSocket**. **SSE** is enough if the phone only listens. If news may be a minute late, simple **polling** is fine.",
    insight: "Don't pick WebSockets because they sound modern. Open lines make every release and every restart harder.",
    code: "choose",
    active: ["p1", "p2", "l1", "l2"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  phones(s);
  s.infra("api", 0, 0, { caption: "app server", title: "Match API", icon: "server", status: "up", props: [{ key: "answers", value: "nothing new" }], load: 0.3 });
  s.infra("score", 0, 0, { caption: "service", title: "Score service", icon: "activity", status: "up", props: [{ key: "score", value: "1 : 0" }] });
  s.edge("p1-api-x", "p1", "api", { variant: "chaos" }).edge("p2-api-x", "p2", "api", { variant: "chaos" }).edge("api-score-x", "api", "score", { variant: "chaos" });
  s.metric("requests a second", "2");
  s.step({
    title: "Just keep asking",
    narrative: "Each phone asks *anything new?* every second. This is called **polling**. It's five lines of code, and any server can do it.",
    insight: "For two phones, or for news once an hour, this is a fine answer.",
    code: "ask",
    active: ["p1", "p2", "api"],
    packet: { edge: "p1-api-x", label: "anything new?" },
    traffic: [{ edge: "p2-api-x", label: "anything new?", delay: 0.2 }],
  });
  s.metric("useful answers", "1 in 2,000", { tone: "danger", bar: 0.02 });
  s.step({
    title: "Almost always: no",
    narrative: "A match has two or three goals in 90 minutes. That's 5,400 questions from each phone, and nearly all answers are **nothing new**.",
    insight: "Each question carries cookies and headers, often 1 KB or more, to hear one word.",
    code: "nothing",
    active: ["p1", "p2", "api"],
    packet: { edge: "p1-api-x", label: "nothing new", reverse: true },
    traffic: [{ edge: "p2-api-x", label: "nothing new", reverse: true, delay: 0.2 }],
  });
  s.patchInfra("api", { load: 1, status: "busy" });
  s.prop("api", "answers", "very slow", "danger");
  s.metric("requests a second", "100,000", { tone: "danger", bar: 1 });
  s.mem("servers", "busy saying no", "error");
  s.step({
    title: "100,000 phones ask every second",
    narrative: "The match gets exciting, and everybody opens the app. The servers get **100,000 requests a second**, although nothing has happened.",
    insight: "The cost depends on how many people wait, not on how much news there is.",
    code: "load",
    active: ["p1", "p2", "api", "score"],
    packet: { edge: "p1-api-x", label: "new?", tone: "danger" },
    traffic: [
      { edge: "p2-api-x", label: "new?", tone: "danger" },
      { edge: "p1-api-x", label: "new?", tone: "danger", delay: 0.35 },
      { edge: "p2-api-x", label: "new?", tone: "danger", delay: 0.35 },
      { edge: "api-score-x", label: "new?", tone: "danger", delay: 0.2 },
    ],
  });
  s.prop("score", "score", "2 : 0", "accent").prop("p1", "heard it", "9 s late", "danger");
  s.metric("requests a second", "10,000", { tone: "warning", bar: 0.3 });
  s.mem("ask less often", "news comes late", "error");
  s.step({
    title: "Ask less, hear it later",
    narrative: "They change it to every 10 seconds. The servers are fine again, but now the goal shows up to **10 seconds late**. The neighbour already shouted.",
    insight: "With polling you always pay: either with load, or with waiting.",
    code: "late",
    active: ["p1", "api", "score"],
    packet: { edge: "p1-api-x", label: "goal, 9 s ago", tone: "warning", reverse: true },
  });
  return s.steps;
}

export const realtime: PatternDefinition = {
  ...lessonInfo("realtime"),
  intent: "How does a phone hear news at once? Keep asking, or keep a line open so that the server can speak first. See what each way costs, and when to pick it.",
  controls: [
    {
      type: "select",
      key: "kind",
      label: "Keep the line open with",
      options: [
        { value: "ws", label: "WebSocket", icon: "cable" },
        { value: "sse", label: "SSE", icon: "radio" },
        { value: "long", label: "Long polling", icon: "timer" },
      ],
    },
    { type: "toggle", key: "drop", label: "Maya loses the signal", icon: "unplug" },
  ],
  defaultConfig: { kind: "ws", drop: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/realtime"),
  anti: { title: "Ask every second", build: buildAnti },
  guide: {
    useWhen: [
      "People must see changes within a second: chat, live scores, prices, a driver on a map.",
      "Many people wait, and news is rare. Asking again and again would be mostly wasted.",
      "The server knows something first, and the phone can't guess when.",
    ],
    avoidWhen: [
      "News may be a minute late, such as a daily report. Polling is simpler and works everywhere.",
      "The app is closed. An open line is gone then, and you need a push notification.",
      "You have a handful of users. Ask every few seconds, and spend your time on something else.",
    ],
    related: [
      { id: "pubSub", note: "The bus behind the live servers: say it once, and all of them hear it." },
      { id: "chatSystem", note: "A whole design built around open lines in both directions." },
      { id: "loadBalancer", note: "Spreads the open lines. They last for hours, so *fewest connections* works better than taking turns." },
      { id: "notificationSystem", note: "Reaches people when the app is closed." },
    ],
  },
  interview: {
    pitch:
      "With **polling** the phone keeps asking, so you pay for every *no*. With an **open line** the server speaks first. If both sides talk, as in a chat, I take a **WebSocket**. If the phone only listens, **SSE** is simpler, because it's plain HTTP and reconnects by itself. Each live server knows only its own lines, so I put a **message bus** behind them. Every message has a number, so a phone that was offline can ask for what it missed.",
    followUps: [
      {
        level: "beginner",
        q: "What's the difference between polling and long polling?",
        a: "With **polling** the server answers at once, even if there is nothing new, and the phone asks again later. With **long polling** the server waits with the answer until there is news. So there are far fewer requests, and you hear the news at once.",
      },
      {
        level: "beginner",
        q: "Why can't the server just call the phone?",
        a: "The phone sits behind a router and has no address of its own that others can reach. So the phone must open the line. After that, the server can use it in the other direction.",
      },
      {
        level: "beginner",
        q: "WebSocket or SSE for a live score?",
        a: "**SSE**. The phone only listens. It's normal HTTP, so proxies and logins work as usual, and the browser reconnects by itself. A WebSocket would work too, but you'd build those parts yourself.",
      },
      {
        level: "experienced",
        q: "Maya and Leo are on different servers. How does her message reach him?",
        a: "Her server publishes it on a **bus**, such as Redis pub/sub. Leo's server listens there and sends it down his line. For a very big system, a small table says which server each user is on, so only that server gets the message.",
      },
      {
        level: "experienced",
        q: "How do you release a new version when lines stay open for hours?",
        a: "The old server stops taking new lines and asks its phones to **reconnect**, a few at a time. They land on other servers and continue from the last message they saw. After a few minutes it's empty and can stop.",
      },
      {
        level: "experienced",
        q: "How do you check who is on the other end?",
        a: "Check the login when the line opens, and close it when that login ends. In browsers, also check which **website** opened the line, because a WebSocket doesn't follow the usual cross-site rules. And check rights for every channel somebody wants to listen to.",
      },
      {
        level: "senior",
        q: "How many lines can one server hold?",
        a: "Often 100,000 or more. A quiet line is mostly memory, so the limits are open files, memory for buffers, and the moment when **everyone** gets a message. 100,000 people times 1 KB is 100 MB for a single goal. I'd plan for that burst and for one server failing, not for the quiet time.",
      },
      {
        level: "senior",
        q: "A live server crashes. What happens to its 50,000 phones?",
        a: "They all notice and reconnect. If they do it at once, they can bring down the next server too. So each phone waits a **random** time first, and longer after each failure. The servers also limit how many new lines they accept a second.",
      },
      {
        level: "senior",
        q: "One phone is very slow. What do you do with its messages?",
        a: "They pile up in the server's memory, so I set a limit per line. For a score, only the **newest** counts, so I drop the older ones. For a chat, nothing may be lost, so I close the line and let the phone fetch the rest from the database.",
      },
    ],
    tradeoffs: [
      "Polling is simple and works everywhere, but you choose between load and delay.",
      "Open lines are fast, but servers now remember who is connected. That makes releases, crashes and balancing harder.",
      "SSE is easier to run than WebSockets, but it goes one way and sends only text.",
    ],
    numbers: [
      "100,000 phones that ask every second = 100,000 requests a second, even when nothing happens",
      "A WebSocket adds 2 to 14 bytes to a message. A normal request often carries 1 KB of headers",
      "Over HTTP/1.1 a browser opens at most 6 connections to a site, so many tabs with SSE get stuck. HTTP/2 fixes that",
    ],
  },
  refactor: [
    {
      title: "Open a line and keep it",
      narrative: "The phones stop asking. Each one opens a single line to a live server and waits.",
      insight: "100,000 requests a second turn into 100,000 quiet lines.",
      code: "open",
      cut: ["api"],
      add: ["l1", "p1", "p2"],
      wire: ["p1-l1"],
    },
    {
      title: "Add a second live server",
      narrative: "One server has a limit, and it can crash. So the lines are spread over two.",
      insight: "Now there's a new problem: a goal must reach the phones on **both**.",
      code: "keep",
      add: ["l2"],
      wire: ["p2-l2"],
    },
    {
      title: "Put a bus in the middle",
      narrative: "The score service publishes each goal once. All live servers listen.",
      insight: "You can add more live servers, and the score service never notices.",
      code: "publish",
      add: ["bus", "score"],
      wire: ["score-bus", "bus-l1", "bus-l2"],
    },
  ],
};
