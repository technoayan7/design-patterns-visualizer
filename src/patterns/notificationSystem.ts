import { Scene, readBool } from "./scene";
import type { IconName } from "../components/flow/icons";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const CHANNELS: Array<{ id: "push" | "email" | "sms"; name: string; icon: IconName; via: string }> = [
  { id: "push", name: "Push", icon: "bell", via: "Apple / Google" },
  { id: "email", name: "Email", icon: "mail", via: "email company" },
  { id: "sms", name: "SMS", icon: "message", via: "SMS company 1" },
];

function build(config: PatternConfig): SimStep[] {
  const night = readBool(config, "night");
  const down = readBool(config, "down");
  const sale = readBool(config, "sale");
  const s = new Scene();

  s.infra("shop", 0, 0, { caption: "service", title: "Parcel service", icon: "truck", status: "up", props: [{ key: "parcel 91", value: "on its way" }] });
  s.infra("api", 0, 0, { caption: "service", title: "Notifications", icon: "send", status: "up", props: [{ key: "seen events", value: "0" }], load: 0.1 });
  s.infra("prefs", 0, 0, { caption: "database + cache", title: "User settings", icon: "settings", props: [{ key: "Maya", value: "push ✓ SMS ✓ email ✗" }, { key: "quiet hours", value: "22:00 – 08:00" }] });
  for (const c of CHANNELS) {
    s.infra(`q-${c.id}`, 0, 0, { caption: "queue", title: `${c.name} queue`, icon: "partition", status: "up", props: [{ key: "waiting", value: "0" }] });
    s.infra(`w-${c.id}`, 0, 0, { caption: "sender", title: `${c.name} sender`, icon: c.icon, status: "up", props: [{ key: "sends via", value: c.via }], load: 0.1 });
    s.edge(`api-${c.id}`, "api", `q-${c.id}`);
    s.edge(`${c.id}-w`, `q-${c.id}`, `w-${c.id}`);
  }
  s.edge("shop-api", "shop", "api", { label: "event" });
  s.edge("api-prefs", "api", "prefs", { label: "may I?" });
  s.edge("prefs-push", "prefs", "w-push", { label: "phones" });

  s.metric("messages", "120 / s", { tone: "success", bar: 0.1 }).metric("sent twice", "0", { tone: "success" });
  s.mem("10 million messages a day", "≈ 120 per second", "value");
  s.step({
    title: "Start with the numbers",
    narrative: "Say we send **10 million messages a day**: push, email and SMS. That's about 120 per second, but a big sale can bring **millions at once**.",
    insight: "Three things make this hard: big bursts, outside companies that fail, and users who hate too many messages.",
    code: "size",
    active: ["shop", "api"],
  });

  s.mem("event", "e-501 · parcel 91 on its way", "new");
  s.prop("api", "seen events", "e-501", "success");
  s.step({
    title: "Something happened: tell the user",
    narrative: "The parcel service only says *what* happened: **parcel 91 is on its way**, with an event id, `e-501`. It doesn't know how the user is told.",
    insight: "If the same event comes again, the id is already known, and nothing is sent twice.",
    code: "event",
    active: ["shop", "api"],
    packet: { edge: "shop-api", label: "e-501: on its way" },
  });

  s.step({
    title: "Ask the user's settings first",
    narrative: "Maya wants push and SMS for parcels, but **no email**. The service checks this before it does anything else, and picks her language.",
    insight: "Respecting settings is often the law, not only good manners. It also saves money: every SMS costs something.",
    code: "prefs",
    active: ["api", "prefs"],
    packet: { edge: "api-prefs", label: "Maya, parcels?" },
    traffic: [{ edge: "api-prefs", label: "push, SMS", tone: "success", reverse: true, delay: 0.6 }],
  });

  if (night) {
    s.mem("clock at Maya's place", "23:40", "value");
    s.prop("q-push", "later", "1, at 08:00", "warning").prop("q-sms", "later", "1, at 08:00", "warning");
    s.step({
      title: "It's 23:40 where Maya lives",
      narrative: "Maya has quiet hours from 22:00 to 08:00. A parcel update can wait, so both messages are saved for **08:00 her time**.",
      insight: "Each message type has a level. A **login code** or a fraud warning is sent at once, day or night.",
      code: "quiet",
      active: ["api", "q-push", "q-sms"],
      packet: { edge: "api-push", label: "at 08:00", tone: "warning" },
      traffic: [{ edge: "api-sms", label: "at 08:00", tone: "warning", delay: 0.2 }],
    });
    s.mem("clock at Maya's place", "08:00", "value");
    s.prop("q-push", "later", "0").prop("q-sms", "later", "0");
  }

  s.prop("q-push", "waiting", "1", "accent").prop("q-sms", "waiting", "1", "accent");
  s.step({
    title: night ? "At 08:00 they join the queues" : "One queue for each channel",
    narrative: "The service puts one job in the **push** queue and one in the **SMS** queue. Then it's done. It never waits for an outside company.",
    insight: "If SMS is slow, only the SMS queue grows. Push doesn't even notice.",
    code: "queue",
    active: ["api", "q-push", "q-sms"],
    packet: { edge: "api-push", label: "push job", tone: "success" },
    traffic: [{ edge: "api-sms", label: "SMS job", tone: "success", delay: 0.2 }],
  });

  s.prop("q-push", "waiting", "0");
  s.prop("w-push", "Maya", "delivered", "success");
  if (!down) {
    s.prop("q-sms", "waiting", "0");
    s.prop("w-sms", "Maya", "delivered", "success");
  }
  s.step({
    title: "Senders do the slow part",
    narrative: `Each sender takes jobs from its queue, fills in the text and calls the outside company.${down ? " Push is out. The SMS sender picks up its job next." : " Maya's phone buzzes."}`,
    insight: "A queue can deliver a job twice. So each sender remembers *event + user + channel* and skips a repeat.",
    code: "send",
    active: down ? ["q-push", "w-push"] : ["q-push", "w-push", "q-sms", "w-sms"],
    packet: { edge: "push-w", label: "on its way", tone: "success" },
    traffic: down ? [] : [{ edge: "sms-w", label: "on its way", tone: "success", delay: 0.2 }],
  });

  if (down) {
    s.patchInfra("w-sms", { status: "busy" });
    s.prop("w-sms", "Maya", "failed, try again", "danger").prop("q-sms", "waiting", "4,000", "danger");
    s.metric("SMS waiting", "4,000", { tone: "danger", bar: 0.8 });
    s.step({
      title: "The SMS company is down",
      narrative: "Every SMS fails. The sender waits 1 second, then 2, then 4, and tries again. The SMS queue grows, but **nothing is lost**.",
      insight: "The waits get longer and slightly random, so we don't hit the company with all messages the moment it's back.",
      code: "retry",
      active: ["q-sms", "w-sms"],
      packet: { edge: "sms-w", label: "failed", tone: "danger", reverse: true },
    });
    s.patchInfra("w-sms", { status: "up" });
    s.prop("w-sms", "sends via", "SMS company 2", "success").prop("w-sms", "Maya", "delivered", "success").prop("q-sms", "waiting", "0", "success");
    s.metric("SMS waiting", "0", { tone: "success", bar: 0 });
    s.infra("dead", 0, 0, { caption: "dead-letter queue", title: "Gave up", icon: "box", props: [{ key: "wrong numbers", value: "3" }] });
    s.edge("sms-dead", "w-sms", "dead", { label: "after 5 tries" });
    s.step({
      title: "Switch to the second company",
      narrative: "After too many failures, the sender moves to **SMS company 2** and works through the queue. Three messages still fail after 5 tries and are put aside.",
      insight: "Put hopeless messages in a separate place (a dead-letter queue). There they can't block the others, and a person can look at them.",
      code: "failover",
      active: ["q-sms", "w-sms", "dead"],
      packet: { edge: "sms-w", label: "on its way", tone: "success" },
      traffic: [{ edge: "sms-dead", label: "wrong number", tone: "warning", delay: 0.6 }],
    });
  }

  if (sale) {
    s.infra("q-bulk", 0, 0, { caption: "queue · can wait", title: "Ads queue", icon: "partition", status: "up", props: [{ key: "waiting", value: "10,000,000", tone: "warning" }] });
    s.edge("api-bulk", "api", "q-bulk");
    s.edge("bulk-w", "q-bulk", "w-push", { label: "when there's room" });
    s.patchInfra("api", { load: 0.7 });
    s.metric("ads waiting", "10 million", { tone: "warning", bar: 1 }).metric("login code", "2 s", { tone: "success", bar: 0.05 });
    s.step({
      title: "A sale message to 10 million people",
      narrative: "The marketing team presses **Send**. These messages go to a separate **ads queue**, and senders take from it only when nothing important is waiting.",
      insight: "With one shared queue, a login code would wait behind 10 million ads. Two queues keep it at 2 seconds.",
      code: "priority",
      active: ["api", "q-bulk", "w-push"],
      packet: { edge: "api-bulk", label: "10M ads", tone: "warning" },
      traffic: [{ edge: "bulk-w", label: "ad", delay: 0.4 }, { edge: "bulk-w", label: "ad", delay: 0.6 }, { edge: "api-push", label: "login code", tone: "success", delay: 0.7 }],
    });
  }

  s.prop("prefs", "Maya's old phone", "removed", "success");
  s.mem("Maya", "push delivered · old phone removed", "new");
  s.step({
    title: "Learn from what happened",
    narrative: "Apple says Maya's **old phone** no longer has the app. The sender reports that, and we stop sending to it. Emails that bounce are handled the same way.",
    insight: "Sending again and again to dead addresses costs money, and mail companies start to treat you as spam.",
    code: "feedback",
    active: ["w-push", "prefs"],
    packet: { edge: "prefs-push", label: "old phone is gone", tone: "warning", reverse: true },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("shop", 0, 0, { caption: "service", title: "Parcel service", icon: "truck", status: "up", props: [{ key: "parcel 91", value: "on its way" }] });
  for (const c of CHANNELS) s.infra(`w-${c.id}`, 0, 0, { caption: "outside company", title: c.name, icon: c.icon, status: "up", props: [] });
  s.edge("shop-email-x", "shop", "w-email", { variant: "chaos" });
  s.edge("shop-sms-x", "shop", "w-sms", { variant: "chaos" });
  s.edge("shop-push-x", "shop", "w-push", { variant: "chaos" });
  s.metric("time per parcel", "0.9 s", { tone: "warning", bar: 0.3 });
  s.step({
    title: "The service calls everyone itself",
    narrative: "To update one parcel, the service calls the email company, then the SMS company, then push. It **waits** for each one.",
    insight: "Telling people about the parcel now takes longer than updating the parcel.",
    code: "direct",
    active: ["shop", "w-email", "w-sms", "w-push"],
    packet: { edge: "shop-email-x", label: "1. email" },
    traffic: [{ edge: "shop-sms-x", label: "2. SMS", delay: 0.4 }, { edge: "shop-push-x", label: "3. push", delay: 0.8 }],
  });
  s.patchInfra("w-sms", { status: "down" });
  s.patchInfra("shop", { status: "busy" });
  s.prop("shop", "parcel 91", "update failed", "danger");
  s.metric("time per parcel", "30 s", { tone: "danger", bar: 1 });
  s.step({
    title: "The SMS company goes down",
    narrative: "The call hangs for 30 seconds and fails. Now **the parcel can't be updated**, because of a text message.",
    insight: "A nice extra has become a reason for the main job to fail.",
    code: "hang",
    active: ["shop", "w-sms"],
    packet: { edge: "shop-sms-x", label: "…", tone: "danger" },
  });
  s.patchInfra("w-sms", { status: "up" });
  s.prop("w-email", "Maya got", "2 emails", "danger");
  s.metric("sent twice", "1", { tone: "danger", bar: 1 });
  s.step({
    title: "Try again, from the start",
    narrative: "The service runs the whole thing again. The email had already gone out, so Maya gets the **same email twice**.",
    insight: "Nothing remembers what was already sent.",
    code: "again",
    active: ["shop", "w-email"],
    packet: { edge: "shop-email-x", label: "same email", tone: "danger" },
  });
  s.patchInfra("shop", { status: "up" });
  s.prop("shop", "parcel 91", "on its way");
  s.prop("w-sms", "Maya got", "an ad at 03:00", "danger");
  s.mem("Maya", "deletes the app", "error");
  s.step({
    title: "An ad at three in the morning",
    narrative: "Another team adds its own SMS code for ads. It checks no settings and no clock. Maya's phone buzzes at **03:00**.",
    insight: "When every team sends by itself, nobody looks after the user. People turn off everything, even the messages they need.",
    code: "spam",
    active: ["shop", "w-sms"],
    packet: { edge: "shop-sms-x", label: "SALE!!!", tone: "danger" },
  });
  return s.steps;
}

export const notificationSystem: PatternDefinition = {
  id: "notificationSystem",
  name: "Design a Notification System",
  category: "caseStudies",
  tagline: "The right message, once, and not at 3 a.m.",
  intent: "Send push, email and SMS for many services: respect each user's settings, survive outside companies that fail, and keep urgent messages fast during a big burst.",
  controls: [
    { type: "toggle", key: "night", label: "It's night for the user", icon: "timer" },
    { type: "toggle", key: "down", label: "SMS company is down", icon: "unplug" },
    { type: "toggle", key: "sale", label: "Send 10 million ads", icon: "trending" },
  ],
  defaultConfig: { night: false, down: false, sale: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 50], [32, 50], [60, 18], [60, 50], [60, 82], [90, 18], [90, 50], [90, 82]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [2, 5], [3, 6], [4, 7]],
  },
  snippets: () => import("./snippets/notificationSystem"),
  anti: { title: "Every service sends by itself", build: buildAnti },
  guide: {
    useWhen: [
      "An interviewer asks for a notification, alert or messaging service.",
      "Many services need to tell users something, and each one does it in its own way.",
      "You send through outside companies that are sometimes slow or down.",
    ],
    avoidWhen: [
      "You only send a few emails a day. One call from a background job is enough.",
      "People are chatting live. That needs an open connection, as in a chat app.",
      "You could buy it: ready-made services handle templates, settings and several companies for you.",
    ],
    related: [
      { id: "pubSub", note: "Services publish *what happened*. The notification service is one of several listeners." },
      { id: "retry", note: "Failed sends are tried again, with longer and slightly random waits." },
      { id: "circuitBreaker", note: "Notices that a company is down and stops calling it, so the second one can take over." },
      { id: "rateLimiter", note: "Limits how many messages one user gets a day, and how fast we call each company." },
    ],
  },
  interview: {
    pitch:
      "Other services only publish **what happened**. The notification service drops repeats by event id, checks the user's **settings and quiet hours**, and puts one job on a **queue for each channel**: push, email, SMS. Senders take the jobs and call the outside companies, with retries and a second company as backup. Login codes and ads go through **different queues**, so 10 million ads never slow down a code.",
    followUps: [
      {
        level: "beginner",
        q: "Why put a queue between the service and the senders?",
        a: "Outside companies can be slow or down. With a queue, the jobs simply wait, and nothing is lost. The service that sent the event is already done and doesn't notice.",
      },
      {
        level: "beginner",
        q: "How does a push message reach the phone?",
        a: "The phone keeps one connection open to **Apple** (APNs) or **Google** (FCM). When the app is installed, it gets a token for that phone. We send the message and the token to Apple or Google, and they pass it on.",
      },
      {
        level: "experienced",
        q: "How do you avoid sending the same message twice?",
        a: "Each event has an id. Before sending, save *event + user + channel* with a unique rule, and skip if it's already there. One small gap stays: we may crash right after the company accepted the message. If the company takes an idempotency key, send one. If not, a rare double is better than a lost message.",
      },
      {
        level: "experienced",
        q: "What do you retry, and what don't you?",
        a: "Retry when it may work later: timeouts, *too many requests*, server errors. Don't retry when it never will: a wrong number, a removed app, a user who opted out. Stop after a few tries, and give up when the message is too old. A login code after 10 minutes is useless.",
      },
      {
        level: "experienced",
        q: "How do you stop users from getting too many messages?",
        a: "Count messages per user and day in Redis, with a limit for each type. Combine small ones: *Ravi and 12 others liked your photo*. Never limit security messages.",
      },
      {
        level: "senior",
        q: "Marketing wants to reach 50 million people in 10 minutes. How?",
        a: "That's about 83,000 a second, so first check what Apple, Google and our own site can take. Split the user list into parts, and let many workers fill the ads queue bit by bit. Senders keep to a fixed speed. Remember that people will **tap** the message: spread it over time, or the shop itself goes down.",
      },
      {
        level: "senior",
        q: "How do you know that messages really arrive?",
        a: "Follow each message through its states: accepted, sent, delivered, opened. Companies report back through webhooks, but not always, and push has no sure *delivered*. So watch rates for each company, country and app version, and alert when one drops. For login codes, measure how many people type the code: that's the number that counts.",
      },
      {
        level: "senior",
        q: "Three teams add new message types every week. How do you keep order?",
        a: "Make a new type a piece of **config**, not code: name, owner, template, channels, level, limit. The platform enforces settings, quiet hours and limits for everyone, so no team can skip them. Try templates on a few percent of users first, and show each team its numbers, including how many people turned it off.",
      },
    ],
    tradeoffs: [
      "One shared service keeps the rules in one place, but when it breaks, everyone is silent.",
      "Trying again means nothing gets lost, but sometimes a message arrives twice.",
      "More queues keep urgent messages fast, but there is more to run and watch.",
    ],
    numbers: [
      "10 million messages a day ≈ 120 per second, with bursts 100 times higher",
      "A push message can carry at most 4 KB, so send a short text and an id",
      "Push is almost free, email costs very little, and SMS costs the most by far",
    ],
  },
  refactor: [
    {
      title: "Say what happened, nothing more",
      narrative: "The parcel service sends one event to a new notification service and carries on.",
      insight: "The main job no longer depends on any outside company.",
      code: "event",
      cut: ["shop-email-x", "shop-sms-x", "shop-push-x"],
      add: ["shop", "api"],
      wire: ["shop-api"],
    },
    {
      title: "Check the user's settings",
      narrative: "One place knows which channels each user wants, their language and their quiet hours.",
      insight: "No team can forget the rules, because no team sends by itself.",
      code: "prefs",
      add: ["prefs"],
      wire: ["api-prefs"],
    },
    {
      title: "Give each channel its own queue",
      narrative: "Push, email and SMS jobs wait in separate queues.",
      insight: "A problem with one company stays in one queue.",
      code: "queue",
      add: ["q-push", "q-email", "q-sms"],
      wire: ["api-push", "api-email", "api-sms"],
    },
    {
      title: "Let senders do the slow work",
      narrative: "Senders take jobs, call the companies, try again when it fails, and skip what was already sent.",
      insight: "More messages? Start more senders for just that channel.",
      code: "send",
      add: ["w-push", "w-email", "w-sms"],
      wire: ["push-w", "email-w", "sms-w"],
    },
    {
      title: "Report back what happened",
      narrative: "Dead phones and bouncing addresses are removed from the settings.",
      insight: "The list of addresses stays clean by itself.",
      code: "feedback",
      wire: ["prefs-push"],
    },
  ],
};
