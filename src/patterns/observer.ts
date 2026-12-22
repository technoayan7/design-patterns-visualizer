import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";
import type { IconName } from "../components/flow/icons";

type SubId = "phone" | "email" | "tv";

interface SubSpec {
  id: SubId;
  title: string;
  icon: IconName;
  reaction: string;
}

const SUBS: SubSpec[] = [
  { id: "phone", title: "PhoneApp", icon: "phone", reaction: "shows a pop-up on the lock screen" },
  { id: "email", title: "EmailBox", icon: "mail", reaction: "drops an email in the inbox" },
  { id: "tv", title: "SmartTv", icon: "dashboard", reaction: "adds it to *Up Next*" },
];

const VIDEO = "Cat plays piano";

function build(config: PatternConfig): SimStep[] {
  const on = SUBS.filter((sub) => readBool(config, sub.id, true));
  const s = new Scene();

  s.uml("channel", 0, 0, {
    title: "Channel",
    stereotype: "class",
    icon: "radio",
    note: "the publisher",
    props: [
      { key: "subscribers", value: "0" },
      { key: "latest", value: "—" },
    ],
    methods: ["subscribe()", "unsubscribe()", "upload()"],
  });
  for (const sub of SUBS) {
    s.uml(sub.id, 400, 0, {
      title: sub.title,
      stereotype: "class",
      icon: sub.icon,
      note: "is a Subscriber",
      tone: on.includes(sub) ? undefined : "neutral",
      props: [{ key: "status", value: on.includes(sub) ? "—" : "not subscribed", tone: on.includes(sub) ? undefined : "neutral" }],
      methods: ["onVideo()"],
    });
  }
  s.mem("channel", "Channel", "new").mem("subscribers", "[]");
  s.step({
    title: "A new channel opens",
    narrative: "`new Channel()` starts with an empty subscriber list. It has no idea who the phone, email or TV are.",
    insight: "The channel only knows one thing about its fans: they all have an `onVideo()` button it can press.",
    code: "new",
    active: ["channel"],
  });

  on.forEach((sub, i) => {
    s.edge(`channel-${sub.id}`, "channel", sub.id, { label: "onVideo()" });
    s.prop("channel", "subscribers", i + 1).prop(sub.id, "status", "subscribed", "success");
    s.mem("subscribers", `[${on.slice(0, i + 1).map((x) => x.title).join(", ")}]`);
    s.step({
      title: `${sub.title} hits Subscribe`,
      narrative: `\`channel.subscribe(${sub.id})\` just adds it to the list. Turn the chip above off and it never joins.`,
      insight: "Fans sign up themselves, at runtime. The channel's code doesn't change.",
      code: `sub-${sub.id}`,
      active: ["channel", sub.id],
      packet: { edge: `channel-${sub.id}`, label: "subscribe()", reverse: true, tone: "success" },
      calls: { channel: "subscribe()" },
    });
  });

  s.prop("channel", "latest", VIDEO, "success");
  s.mem("video", `"${VIDEO}"`, "new");
  s.step({
    title: `Upload: "${VIDEO}"`,
    narrative: `The creator calls \`channel.upload("${VIDEO}")\`. This is the moment every subscriber cares about.`,
    insight: "Something changed in one place, and many others need to hear about it.",
    code: "upload",
    active: ["channel"],
    calls: { channel: "upload()" },
  });

  s.step({
    title: on.length ? `Tell all ${on.length} subscriber${on.length > 1 ? "s" : ""}` : "Nobody to tell",
    narrative: on.length
      ? "A simple `for` loop walks the list and calls `onVideo()` on each one."
      : "The list is empty, so the loop does nothing. No crash, no special case.",
    insight: "One loop works for 0, 3 or 3 million subscribers.",
    code: "loop",
    active: ["channel"],
    calls: { channel: "upload()" },
  });

  for (const sub of on) {
    s.prop(sub.id, "status", "notified", "success").prop(sub.id, "last video", VIDEO, "success");
    s.step({
      title: `${sub.title} reacts`,
      narrative: `${sub.title} ${sub.reaction}. *How* it reacts is its own business.`,
      insight: "Each subscriber decides what to do; the channel just rings the bell.",
      code: `${sub.id}-update`,
      active: ["channel", sub.id],
      packet: { edge: `channel-${sub.id}`, label: `onVideo("${VIDEO}")` },
      calls: { channel: "upload()", [sub.id]: "onVideo()" },
    });
  }

  s.step({
    title: "Unsubscribing is just as easy",
    narrative: "`channel.unsubscribe(phone)` removes it from the list, so the next upload skips it. A new Tablet fan would be one new class plus one `subscribe()`.",
    insight: "Add or remove listeners without ever touching the Channel class.",
    code: "unsubscribe",
    active: ["channel", ...on.map((x) => x.id)],
  });

  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("channel", 0, 0, {
    title: "Channel",
    stereotype: "god",
    icon: "radio",
    tone: "danger",
    note: "knows every viewer by name",
    props: [
      { key: "phone", value: "new PhoneApp()" },
      { key: "email", value: "new EmailBox()" },
      { key: "tv", value: "new SmartTv()" },
    ],
    methods: ["upload()"],
  });
  s.uml("phoneX", 400, -200, { title: "PhoneApp", stereotype: "class", icon: "phone", methods: ["showPopup()"] });
  s.uml("emailX", 400, 0, { title: "EmailBox", stereotype: "class", icon: "mail", methods: ["sendEmail()"] });
  s.uml("tvX", 400, 200, { title: "SmartTv", stereotype: "class", icon: "dashboard", methods: ["addToUpNext()"] });
  s.edge("c-p", "channel", "phoneX", { variant: "chaos" });
  s.edge("c-e", "channel", "emailX", { variant: "chaos" });
  s.edge("c-t", "channel", "tvX", { variant: "chaos" });
  s.mem("channel", "Channel (3 hard-coded viewers)", "error");

  s.step({
    title: "The channel builds its own viewers",
    narrative: "Channel creates a PhoneApp, an EmailBox and a SmartTv itself, as fields.",
    insight: "Every viewer is welded into the channel. You can't have one without the others.",
    code: "fields",
    active: ["channel", "phoneX", "emailX", "tvX"],
  });
  s.prop("channel", "latest", VIDEO);
  s.step({
    title: "Upload calls each one by name",
    narrative: `\`upload("${VIDEO}")\` has one line per viewer, each with a different method name.`,
    insight: "The channel must know every viewer's API.",
    code: "upload",
    active: ["channel"],
    calls: { channel: "upload()" },
  });
  s.step({
    title: "Phone, then email, then TV",
    narrative: "`phone.showPopup()`, `email.sendEmail()`, `tv.addToUpNext()`. Hard-coded, in a fixed order.",
    insight: "Want to turn email off for one user? You'd need an `if` inside Channel.",
    code: "phone",
    active: ["channel", "phoneX", "emailX", "tvX"],
    packet: { edge: "c-p", label: "showPopup()", tone: "danger" },
  });
  s.uml("tablet", 400, 400, {
    title: "Tablet",
    stereotype: "class",
    icon: "phone",
    ghost: true,
    tone: "danger",
    props: [{ key: "status", value: "needs Channel edit", tone: "danger" }],
  });
  s.edge("c-tab", "channel", "tablet", { variant: "chaos" });
  s.mem("Channel.java", "edited again", "error");
  s.step({
    title: "A Tablet viewer shows up",
    narrative: "To add one new viewer you must open Channel, add a field and add another line to `upload()`.",
    insight: "Every new listener means editing (and re-testing) the publisher. That's what breaks big apps.",
    code: "edit",
    active: ["channel", "tablet"],
    packet: { edge: "c-tab", label: "???", tone: "danger" },
  });
  return s.steps;
}

export const observer: PatternDefinition = {
  id: "observer",
  name: "Observer",
  category: "behavioral",
  tagline: "YouTube channel → subscribers get notified",
  intent: "When one thing changes, tell everyone who signed up, without knowing who they are. Like hitting the bell on a YouTube channel.",
  defaultConfig: { phone: true, email: true, tv: true },
  controls: [
    { type: "toggle", key: "phone", label: "PhoneApp", icon: "phone" },
    { type: "toggle", key: "email", label: "EmailBox", icon: "mail" },
    { type: "toggle", key: "tv", label: "SmartTv", icon: "dashboard" },
  ],
  build,
  layout: "auto",
  preview: { nodes: [[20, 30], [80, 10], [80, 30], [80, 50]], edges: [[0, 1], [0, 2], [0, 3]] },
  snippets: () => import("./snippets/observer"),
  anti: {
    title: "Channel calls every viewer by name",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "One change must reach many listeners, and who is listening changes while the app runs (like app notifications).",
      "The sender shouldn't know or care what each listener does with the news.",
      "You want to add a new listener by writing a new class, not editing the sender.",
    ],
    avoidWhen: [
      "There is only ever one listener: just call it directly.",
      "Delivery must be guaranteed or retried: a loop of calls is fire-and-forget (see **Outbox**).",
      "Listeners call back into the sender and trigger more updates: it can loop forever or leak if you forget to unsubscribe.",
    ],
    related: [
      { id: "mediator", note: "Mediator is a group chat where everyone talks; Observer is one channel broadcasting to fans." },
      { id: "command", note: "Wrap each notification as a command if you need to queue or replay it." },
      { id: "outbox", note: "The across-services version: save the event first so it is never lost." },
    ],
  },
  interview: {
    pitch:
      "Observer lets one object **tell everyone who signed up** when something changes, without knowing who they are. A YouTube `Channel` keeps a list of subscribers. When a video is uploaded, it loops over the list and calls `onVideo()` on each one. A phone, an email box or a TV can join or leave at any time, and `Channel` doesn't change.",
    followUps: [
      {
        level: "beginner",
        q: "What does the channel know about its subscribers?",
        a: "Only that each one has an `onVideo()` method. It doesn't know that one is a phone and another is a TV. What they do with the news is up to them.",
      },
      {
        level: "beginner",
        q: "Where have you seen this pattern?",
        a: "Almost everywhere in apps: button click handlers, `addEventListener` in the browser, and notifications. *When this happens, call me* is Observer.",
      },
      {
        level: "experienced",
        q: "What is the most common bug?",
        a: "**Forgetting to unsubscribe.** The channel still holds a link to a closed screen, so that screen can't be cleaned up. This is a **memory leak**, and the dead screen still reacts to events. Always unsubscribe when the listener goes away.",
      },
      {
        level: "experienced",
        q: "One subscriber is slow or throws an error. What happens to the rest?",
        a: "In a simple loop, a slow one makes everyone wait, and an error stops the loop. So **catch errors per subscriber**, and move slow work to a background queue. Then the channel stays fast.",
      },
      {
        level: "senior",
        q: "When is Observer in memory not enough?",
        a: "When the listeners are in **another service**, or when a message must not be lost. An in-memory loop forgets everything if the program crashes. Then use a **message broker**, and save the event together with the data by using an **outbox**.",
      },
      {
        level: "senior",
        q: "How do you keep a system with hundreds of events understandable?",
        a: "Give each event a clear owner and a fixed format. Keep a list of who listens to what. Avoid long chains where one event triggers another and another, because nobody can predict the result. If steps **must** happen in order, write a plain function or a saga instead.",
      },
    ],
    tradeoffs: [
      "You can add listeners freely, but it's harder to see what happens after an upload.",
      "Loose links between objects, but the order of calls shouldn't be relied on.",
      "With only one listener, a direct call is simpler.",
    ],
  },
  refactor: [
    {
      title: "Make PhoneApp a Subscriber",
      narrative: "Add a one-method `Subscriber` interface. PhoneApp implements `onVideo()` and joins with `subscribe()` instead of being built inside Channel.",
      insight: "Once one viewer speaks the interface, the rest follow the same recipe.",
      code: "sub-phone",
      cut: ["phoneX"],
      add: ["phone"],
      wire: ["channel-phone"],
    },
    {
      title: "EmailBox subscribes too",
      narrative: "`sendEmail()` becomes EmailBox's own `onVideo()`. Channel no longer knows email exists.",
      insight: "Each move deletes one hard-coded line from Channel.",
      code: "sub-email",
      cut: ["emailX"],
      add: ["email"],
      wire: ["channel-email"],
    },
    {
      title: "SmartTv subscribes too",
      narrative: "The TV owns its *Up Next* logic and signs up like everyone else.",
      insight: "Behaviour now lives with the viewer that owns it.",
      code: "sub-tv",
      cut: ["tvX"],
      add: ["tv"],
      wire: ["channel-tv"],
    },
    {
      title: "upload() becomes one loop",
      narrative: "Channel just loops over its list. The Tablet is no longer an edit to Channel: it's one new class and one `subscribe()`.",
      insight: "Closed for changes, open for new listeners.",
      code: "loop",
      cut: ["tablet"],
      add: ["channel"],
    },
  ],
};
