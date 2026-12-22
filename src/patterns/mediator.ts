import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const MEMBERS = ["asha", "ben", "chen"] as const;
type MemberId = (typeof MEMBERS)[number];
const NAME: Record<MemberId, string> = { asha: "Asha", ben: "Ben", chen: "Chen" };
const TEXT = "Pizza tonight?";

function build(config: PatternConfig): SimStep[] {
  const sender = readString(config, "sender", MEMBERS, "asha");
  const chenMuted = readBool(config, "muteChen", false);
  const s = new Scene();

  s.uml("chat", 0, 0, {
    title: "GroupChat",
    stereotype: "class",
    icon: "message",
    note: "the mediator",
    props: [
      { key: "members", value: "0" },
      { key: "last message", value: "—" },
    ],
    methods: ["join()", "send()"],
  });
  for (const id of MEMBERS) {
    s.uml(id, 400, 0, {
      title: NAME[id],
      stereotype: "class",
      icon: "phone",
      note: "Member",
      props: [
        { key: "knows", value: "GroupChat only" },
        { key: "muted", value: id === "chen" && chenMuted ? "yes" : "no", tone: id === "chen" && chenMuted ? "warning" : undefined },
        { key: "inbox", value: "—" },
      ],
      methods: ["say()", "receive()"],
    });
  }
  s.mem("chat", "GroupChat", "new").mem("members", "[]");
  s.step({
    title: "A group chat is created",
    narrative: "`new GroupChat()` starts empty. It will be the one place every message goes through.",
    insight: "One hub instead of everyone-to-everyone wiring.",
    code: "new",
    active: ["chat"],
  });

  for (const id of MEMBERS) s.edge(`chat-${id}`, "chat", id, { label: "receive()" });
  s.prop("chat", "members", 3, "success");
  s.mem("members", "[Asha, Ben, Chen]");
  s.step({
    title: "Asha, Ben and Chen join",
    narrative: "Each member gets a reference to the **chat**, not to each other. Asha doesn't even have Ben's number.",
    insight: "Three members, three links. With direct links it would be six, and it grows fast.",
    code: "members",
    active: ["chat", ...MEMBERS],
    calls: { chat: "join()" },
  });

  s.prop("chat", "last message", `${NAME[sender]}: ${TEXT}`, "success");
  s.mem("message", `"${TEXT}" from ${NAME[sender]}`, "new");
  s.step({
    title: `${NAME[sender]} says "${TEXT}"`,
    narrative: `\`${sender}.say("${TEXT}")\` hands the message to the group chat. ${NAME[sender]} doesn't pick who gets it.`,
    insight: "Members only talk to the mediator.",
    code: "say",
    active: [sender, "chat"],
    packet: { edge: `chat-${sender}`, label: `send("${TEXT}")`, reverse: true },
    calls: { [sender]: "say()", chat: "send()" },
  });

  s.step({
    title: "The chat loops over its members",
    narrative: "GroupChat walks its list and skips the sender. It also checks who has muted the group.",
    insight: "The *rules* of delivery live in one place, so they're easy to change.",
    code: "loop",
    active: ["chat"],
    calls: { chat: "send()" },
  });

  let delivered = 0;
  for (const id of MEMBERS.filter((m) => m !== sender)) {
    if (id === "chen" && chenMuted) {
      s.prop("chen", "inbox", "(muted, skipped)", "warning");
      s.step({
        title: "Chen is muted: skipped",
        narrative: "Chen set `muted = true`, so the chat simply doesn't deliver to him. Nobody else had to know.",
        insight: "A new rule like mute touched only the mediator, not every member.",
        code: "mute",
        active: ["chat", "chen"],
        calls: { chat: "send()" },
      });
      continue;
    }
    delivered += 1;
    s.prop(id, "inbox", `${NAME[sender]}: ${TEXT}`, "success");
    s.step({
      title: `Delivered to ${NAME[id]}`,
      narrative: `The chat calls \`${id}.receive("${NAME[sender]}", "${TEXT}")\`. ${NAME[id]}'s phone buzzes.`,
      insight: "Receivers don't know or care how the message found them.",
      code: "deliver",
      active: ["chat", id],
      packet: { edge: `chat-${id}`, label: `receive("${TEXT}")`, tone: "success" },
      calls: { chat: "send()", [id]: "receive()" },
    });
  }

  s.mem("delivered", delivered, "value");
  s.step({
    title: "Nobody knows anybody",
    narrative: `${delivered} member${delivered === 1 ? "" : "s"} got the message, and no member holds a link to another. A fourth friend just calls \`join()\`.`,
    insight: "Many-to-many talk becomes many-to-one: easy to add people, easy to add rules.",
    code: "send",
    active: ["chat", ...MEMBERS],
  });

  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  const others = (id: MemberId) => MEMBERS.filter((m) => m !== id).map((m) => NAME[m]).join(", ");
  for (const id of MEMBERS) {
    s.uml(id, 0, 0, {
      title: NAME[id],
      stereotype: "class",
      icon: "phone",
      tone: "danger",
      note: "keeps everyone's number",
      props: [{ key: "friends", value: `[${others(id)}]`, tone: "danger" }],
      methods: ["say()", "receive()"],
    });
  }
  s.step({
    title: "Every member keeps a list of everyone",
    narrative: "Asha stores Ben and Chen. Ben stores Asha and Chen. Chen stores Asha and Ben.",
    insight: "Each person has to know every other person.",
    code: "fields",
    active: [...MEMBERS],
  });
  const pairs: Array<[MemberId, MemberId, string]> = [
    ["asha", "ben", "a-b"],
    ["asha", "chen", "a-c"],
    ["ben", "asha", "b-a"],
    ["ben", "chen", "b-c"],
    ["chen", "asha", "c-a"],
    ["chen", "ben", "c-b"],
  ];
  for (const [from, to, id] of pairs) s.edge(id, from, to, { variant: "chaos" });
  s.mem("links", "6", "error");
  s.step({
    title: "Wire them up by hand: 6 links",
    narrative: "Three people already need six links. Ten people would need ninety.",
    insight: "Direct links grow like n × (n − 1).",
    code: "wire",
    active: [...MEMBERS],
  });
  s.prop("ben", "inbox", `Asha: ${TEXT}`).prop("chen", "inbox", `Asha: ${TEXT}`);
  s.step({
    title: `Asha says "${TEXT}"`,
    narrative: "Asha loops over *her own* friend list and calls each one directly.",
    insight: "Delivery logic is copied into every member.",
    code: "send",
    active: ["asha", "ben", "chen"],
    packet: { edge: "a-b", label: "receive()", tone: "danger" },
    calls: { asha: "say()", ben: "receive()" },
  });
  s.uml("dan", 0, 0, {
    title: "Dan",
    stereotype: "class",
    icon: "phone",
    ghost: true,
    tone: "danger",
    props: [{ key: "status", value: "edit all 3 lists", tone: "danger" }],
  });
  s.edge("d-a", "dan", "asha", { variant: "chaos" });
  s.edge("d-b", "dan", "ben", { variant: "chaos" });
  s.edge("d-c", "dan", "chen", { variant: "chaos" });
  s.mem("links", "12", "error");
  s.step({
    title: "Dan joins, and Chen wants to mute",
    narrative: "Dan means editing all three lists plus his own (12 links). Mute means changing `say()` in every member.",
    insight: "Every new person or rule touches everyone. That's when group features stop shipping.",
    code: "edit",
    active: ["dan", ...MEMBERS],
    packet: { edge: "d-a", label: "add me?", tone: "danger" },
  });
  return s.steps;
}

export const mediator: PatternDefinition = {
  id: "mediator",
  name: "Mediator",
  category: "behavioral",
  tagline: "WhatsApp group → members talk through the chat",
  intent: "Let objects talk through one middleman instead of directly to each other. Like a WhatsApp group: you post to the group, the group delivers to everyone.",
  defaultConfig: { sender: "asha", muteChen: false },
  controls: [
    {
      type: "select",
      key: "sender",
      label: "Who sends",
      options: [
        { value: "asha", label: "Asha", icon: "send" },
        { value: "ben", label: "Ben", icon: "send" },
        { value: "chen", label: "Chen", icon: "send" },
      ],
    },
    { type: "toggle", key: "muteChen", label: "Chen mutes the group", icon: "bell" },
  ],
  build,
  layout: "auto",
  preview: { nodes: [[50, 30], [15, 10], [85, 10], [50, 55]], edges: [[0, 1], [0, 2], [0, 3]] },
  snippets: () => import("./snippets/mediator"),
  anti: {
    title: "Everyone keeps everyone's number",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Many objects need to talk to many others, and the web of links is getting messy (like chat rooms or a form where fields update each other).",
      "Rules about *who gets what* (mute, admins only) should live in one place.",
      "You want to add a member without editing the existing ones.",
    ],
    avoidWhen: [
      "Only two objects talk: a direct call is simpler.",
      "The mediator starts doing everyone's job: it can turn into a giant do-everything class.",
      "It's a pure one-way broadcast: **Observer** is lighter.",
    ],
    related: [
      { id: "observer", note: "Observer is one sender to many fans; Mediator lets everyone talk through a hub." },
      { id: "facade", note: "A Facade simplifies a subsystem for outsiders; a Mediator coordinates peers inside it." },
      { id: "saga", note: "An orchestrated saga is a mediator that coordinates services step by step." },
    ],
  },
  interview: {
    pitch:
      "Mediator makes objects talk **through one middle object** instead of directly to each other. In a group chat, Asha sends to `GroupChat`, and the chat delivers to Ben and Chen. Members don't hold links to each other. Rules like *mute* live in one place, and adding Dan is one `join()` call.",
    followUps: [
      {
        level: "beginner",
        q: "What is wrong with direct links between members?",
        a: "There are too many. Three people need 6 links, and ten people need 90. Each new person means editing everyone else's list.",
      },
      {
        level: "beginner",
        q: "What does each member know?",
        a: "Only the chat. Asha doesn't know who is in the group or who has muted it. She says *send this*, and the chat does the rest.",
      },
      {
        level: "experienced",
        q: "Mediator vs Observer?",
        a: "**Observer** goes one way: one channel tells many fans. **Mediator** goes many ways: anyone can speak, and the middle object decides who hears it. A mediator holds **rules**. A plain observer list just tells everyone.",
      },
      {
        level: "experienced",
        q: "Where would you use this in a user interface?",
        a: "In a form where fields affect each other. Picking a country changes the list of states, and that turns the *Save* button on or off. Instead of fields calling each other, each one tells the **form**, and the form decides what changes.",
      },
      {
        level: "senior",
        q: "How do you stop the mediator from becoming a \"god object\"?",
        a: "Keep only the **coordination** in it: who should hear about what. Each member keeps its own logic. If unrelated rules pile up, split it by topic. A good warning sign is that every feature, whoever builds it, has to edit the same file.",
      },
      {
        level: "senior",
        q: "How does this compare to choosing between orchestration and choreography?",
        a: "It's the same choice between services. **Orchestration** is a mediator: one service tells the others what to do, so the flow is easy to see, but it's a central point. **Choreography** has no middle: services react to events. It's looser, but nobody can see the whole flow in one place.",
      },
    ],
    tradeoffs: [
      "Many links become a few, but the middle object can grow too large.",
      "Rules are in one place, and so is the risk: if the mediator breaks, nobody can talk.",
      "For two objects, a direct call is simpler.",
    ],
  },
  refactor: [
    {
      title: "Create the GroupChat, move Asha in",
      narrative: "Add a `GroupChat`. Asha drops her friend list and sends through the chat instead.",
      insight: "Start with one member; the program still works for the others.",
      code: "say",
      cut: ["a-b", "a-c"],
      add: ["chat"],
      wire: ["chat-asha"],
    },
    {
      title: "Ben uses the chat too",
      narrative: "Ben's direct links to Asha and Chen go away. He only knows the chat.",
      insight: "Each move removes links instead of adding them.",
      code: "loop",
      cut: ["b-a", "b-c"],
      wire: ["chat-ben"],
    },
    {
      title: "Chen uses the chat too",
      narrative: "The last direct links disappear. Mute becomes a single `if` in the chat's loop.",
      insight: "Six links became three, and rules now have one home.",
      code: "deliver",
      cut: ["c-a", "c-b"],
      wire: ["chat-chen"],
    },
    {
      title: "Dan just joins",
      narrative: "Adding Dan is now one `join()` call. Nobody else changes.",
      insight: "New members cost one link, not one per existing member.",
      code: "join",
      cut: ["dan"],
      add: ["asha", "ben", "chen"],
    },
  ],
};
