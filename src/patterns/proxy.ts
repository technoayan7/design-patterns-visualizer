import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const VISITORS = ["friend", "stranger"] as const;

function build(config: PatternConfig): SimStep[] {
  const who = readString(config, "visitor", VISITORS, "friend");
  const onList = who === "friend";
  const name = onList ? "Riya" : "Max";
  const s = new Scene();

  s.uml("visitor", 0, 0, {
    title: "Visitor",
    stereotype: "client",
    icon: "phone",
    note: "only knows there's a Door",
    props: [
      { key: "name", value: name },
      { key: "result", value: "—" },
    ],
    methods: ["visit()"],
  });
  s.uml("guard", 0, 0, {
    title: "SecurityGuard",
    stereotype: "class",
    icon: "shield",
    note: "proxy · implements Door",
    props: [{ key: "checking", value: "—" }],
    methods: ["enter()"],
  });
  s.uml("list", 0, 0, {
    title: "GuestList",
    stereotype: "class",
    icon: "key",
    props: [{ key: "names", value: "Riya, Sam" }],
    methods: ["contains()"],
  });
  s.uml("logbook", 0, 0, {
    title: "Logbook",
    stereotype: "class",
    icon: "mail",
    props: [{ key: "entries", value: "0" }],
    methods: ["add()"],
  });
  s.uml("apartment", 0, 0, {
    title: "Apartment",
    stereotype: "class",
    icon: "lock",
    note: "the real Door",
    props: [{ key: "people inside", value: "0" }],
    methods: ["enter()"],
  });
  s.edge("visitor-guard", "visitor", "guard", { label: "Door.enter()" });
  s.edge("guard-list", "guard", "list");
  s.edge("guard-log", "guard", "logbook");
  s.edge("guard-apt", "guard", "apartment", { variant: "compose" });

  s.mem("door", "SecurityGuard (looks like a Door)", "new").mem("guard.apartment", "Apartment", "ref");
  s.step({
    title: "A guard stands at the door",
    narrative: "`new SecurityGuard()` holds the real Apartment inside. Visitors get handed a `Door`; they can't tell it's a guard.",
    insight: "A proxy has the *same shape* as the real thing, so nobody has to change how they knock.",
    code: "create",
    active: ["visitor", "guard", "apartment"],
  });

  s.mem("visitor", name);
  s.step({
    title: `${name} knocks`,
    narrative: `\`door.enter("${name}")\`: an ordinary call. It lands with the guard first, not the apartment.`,
    insight: "The visitor's code is the same whether a guard is there or not.",
    code: onList ? "friend" : "stranger",
    active: ["visitor", "guard"],
    packet: { edge: "visitor-guard", label: `enter(${name})` },
    calls: { visitor: "visit()", guard: "enter()" },
  });

  s.prop("guard", "checking", name);
  s.step({
    title: "The guard checks the guest list",
    narrative: `\`guestList.contains("${name}")\`: is ${name} expected today?`,
    insight: "The check lives in one place, in front of the door, for every visitor.",
    code: "check",
    active: ["guard", "list"],
    packet: { edge: "guard-list", label: `${name}?` },
    calls: { guard: "enter()", list: "contains()" },
  });

  if (!onList) {
    s.prop("list", "answer", "no", "danger");
    s.step({
      title: "Not on the list",
      narrative: "Only Riya and Sam are expected. Max isn't one of them.",
      insight: "Switch *Visitor* to Riya to see the door open.",
      code: "check",
      active: ["guard", "list"],
      packet: { edge: "guard-list", label: "no", tone: "danger", reverse: true },
      calls: { list: "contains()" },
    });
    s.prop("logbook", "entries", "1", "warning");
    s.prop("logbook", "last", "Max: turned away", "danger");
    s.mem("logbook[0]", "Max: turned away", "error");
    s.step({
      title: "The attempt goes in the logbook",
      narrative: "The guard writes `Max: turned away` before sending him off.",
      insight: "Even failed visits are recorded, so you can see who tried.",
      code: "log-deny",
      active: ["guard", "logbook"],
      packet: { edge: "guard-log", label: "Max: turned away", tone: "warning" },
      calls: { logbook: "add()" },
    });
    s.prop("visitor", "result", "Sorry, not on the list", "danger");
    s.prop("apartment", "people inside", "0", "success");
    s.mem("result", "turned away", "error");
    s.step({
      title: "Max is turned away",
      narrative: "The guard answers *\"not on the list\"*. The real apartment door was **never touched**.",
      insight: "A proxy can say no before the real object is even bothered.",
      code: "deny",
      active: ["visitor", "guard", "apartment"],
      packet: { edge: "visitor-guard", label: "Sorry!", tone: "danger", reverse: true },
      calls: { visitor: "visit()" },
    });
    return s.steps;
  }

  s.prop("list", "answer", "yes", "success");
  s.step({
    title: "Riya is on the list",
    narrative: "Yes: Riya is expected today. The guard may let her in.",
    insight: "Switch *Visitor* to Max to watch the guard stop a stranger.",
    code: "check",
    active: ["guard", "list"],
    packet: { edge: "guard-list", label: "yes", tone: "success", reverse: true },
    calls: { list: "contains()" },
  });

  s.prop("logbook", "entries", "1", "success");
  s.prop("logbook", "last", "Riya: let in", "success");
  s.mem("logbook[0]", "Riya: let in", "value");
  s.step({
    title: "Write it in the logbook",
    narrative: "`logbook.add(\"Riya: let in\")`: now there's a record of who came in.",
    insight: "Extra jobs like logging sit in the proxy, not in the apartment.",
    code: "log",
    active: ["guard", "logbook"],
    packet: { edge: "guard-log", label: "Riya: let in", tone: "success" },
    calls: { logbook: "add()" },
  });

  s.prop("apartment", "people inside", "1", "success");
  s.step({
    title: "Open the real door",
    narrative: "`apartment.enter(\"Riya\")`: the guard passes the same call on to the real Apartment.",
    insight: "The proxy doesn't replace the real thing; it stands in front of it and forwards the call.",
    code: "delegate",
    active: ["guard", "apartment"],
    packet: { edge: "guard-apt", label: "enter(Riya)" },
    calls: { guard: "enter()", apartment: "enter()" },
  });

  s.prop("visitor", "result", "Welcome!", "success");
  s.mem("result", "Riya is inside", "value");
  s.step({
    title: "Riya is inside",
    narrative: "The answer travels back through the guard: *\"Riya is inside. Welcome!\"*",
    insight: "Same Door, extra control: checking and logging without changing the visitor *or* the apartment.",
    code: "friend",
    active: ["visitor", "guard"],
    packet: { edge: "visitor-guard", label: "Welcome!", tone: "success", reverse: true },
    calls: { visitor: "visit()" },
  });

  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("visitor", 0, 0, {
    title: "Visitor",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "name", value: "Riya" }],
    methods: ["visit()"],
  });
  s.uml("stranger", 0, 0, {
    title: "Stranger",
    stereotype: "client",
    icon: "phone",
    tone: "danger",
    props: [{ key: "name", value: "Max" }],
    methods: ["visit()"],
  });
  s.uml("apartment", 0, 0, {
    title: "Apartment",
    stereotype: "god",
    icon: "lock",
    tone: "danger",
    note: "door wide open",
    props: [{ key: "people inside", value: "0" }],
    methods: ["enter()"],
  });
  s.uml("list", 0, 0, {
    title: "GuestList",
    stereotype: "class",
    icon: "key",
    ghost: true,
    tone: "danger",
    note: "nobody checks it",
    props: [{ key: "names", value: "Riya, Sam" }],
  });
  s.edge("a-visitor-apt", "visitor", "apartment", { variant: "chaos", label: "enter()" });
  s.edge("a-stranger-apt", "stranger", "apartment", { variant: "chaos", label: "enter()" });
  s.edge("a-apt-list", "apartment", "list", { variant: "chaos", label: "never read" });

  s.step({
    title: "No guard, door wide open",
    narrative: "`Apartment.enter()` just says *come in*. Whoever knocks walks straight inside.",
    insight: "With nothing in front of the real object, there's nowhere to put a check.",
    code: "open",
    active: ["apartment"],
  });

  s.prop("apartment", "people inside", "1");
  s.step({
    title: "Riya walks in",
    narrative: "Riya is a friend, so this is fine… this time.",
    insight: "It works only because the right person happened to knock.",
    code: "a-friend",
    active: ["visitor", "apartment"],
    packet: { edge: "a-visitor-apt", label: "enter(Riya)", tone: "warning" },
    calls: { apartment: "enter()" },
  });

  s.prop("apartment", "people inside", "2", "danger");
  s.mem("Max", "inside, uninvited", "error");
  s.step({
    title: "Max walks in too",
    narrative: "A complete stranger knocks, and the door opens just the same.",
    insight: "No check in front means everyone gets the same access.",
    code: "a-stranger",
    active: ["stranger", "apartment"],
    packet: { edge: "a-stranger-apt", label: "enter(Max)", tone: "danger" },
    calls: { apartment: "enter()" },
  });

  s.step({
    title: "The guest list sits unused",
    narrative: "There *is* a guest list, but nothing reads it before opening the door.",
    insight: "A rule nobody enforces is just a note on the fridge.",
    code: "unused-list",
    active: ["apartment", "list"],
    packet: { edge: "a-apt-list", label: "never read", tone: "danger" },
  });

  s.mem("who came in?", "no idea", "error");
  s.step({
    title: "Who came in today?",
    narrative: "Something's missing from the fridge. Who was here? No logbook, so **nobody knows**.",
    insight: "A proxy gives you one spot to check, log and refuse, without touching the real door.",
    code: "no-log",
    active: ["visitor", "stranger", "apartment"],
  });
  return s.steps;
}

export const proxy: PatternDefinition = {
  id: "proxy",
  name: "Proxy",
  category: "structural",
  tagline: "A security guard in front of the apartment door",
  intent: "Put a stand-in with the same shape in front of the real object, so it can check, log or delay calls before passing them on.",
  defaultConfig: { visitor: "friend" },
  controls: [
    {
      type: "select",
      key: "visitor",
      label: "Visitor",
      options: [
        { value: "friend", label: "Riya (on the list)", icon: "shield" },
        { value: "stranger", label: "Max (stranger)", icon: "lock" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 30], [38, 30], [70, 8], [70, 52], [94, 30]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4]],
  },
  snippets: () => import("./snippets/proxy"),
  anti: {
    title: "Anyone walks straight in",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "You want to check, log or limit access to something without changing it or its callers.",
      "The real object is slow or costly (a big image, a remote server) and should only be touched when really needed, like an image that loads only when you scroll to it.",
      "Many callers use the same object and the same rule must apply to all of them.",
    ],
    avoidWhen: [
      "Only one caller needs the extra check: a simple `if` in that caller is enough.",
      "The proxy starts piling up unrelated jobs (checking, caching, logging, retrying): split them up.",
      "Callers need to know they're talking to something slow or remote; a proxy can hide that too well.",
    ],
    related: [
      { id: "decorator", note: "Same shape; Decorator *adds* features you stack up, Proxy *controls access* to the real object." },
      { id: "adapter", note: "Adapter changes the shape to fit; Proxy keeps exactly the same shape." },
      { id: "facade", note: "Facade puts one simple front on many objects; Proxy stands in front of exactly one." },
    ],
  },
  interview: {
    pitch:
      "Proxy is a **stand-in with the same shape** as the real object. Visitors think they're knocking on the apartment door, but a `SecurityGuard` answers. The guard checks the guest list, writes in the logbook, and only then calls the real apartment. The apartment and the visitors don't change.",
    followUps: [
      {
        level: "beginner",
        q: "Why put the check in a guard and not in the apartment?",
        a: "Then the apartment has one job, which is to open the door. The rules live in one place, and you can change them without touching the apartment. Everyone must go through the guard, so nobody can skip the check.",
      },
      {
        level: "beginner",
        q: "What kinds of proxy are there?",
        a: "**Protection**: checks who may call, like our guard. **Lazy** (or virtual): loads a big thing only when it's needed, like an image you scroll to. **Remote**: stands in for something on another machine. **Caching**: remembers earlier answers.",
      },
      {
        level: "experienced",
        q: "Proxy vs Decorator?",
        a: "The code looks the same, but the goal differs. A proxy **controls access** and may never call the real object at all. Max is turned away, and the apartment never hears about it. A decorator always adds something to the result.",
      },
      {
        level: "experienced",
        q: "Have you used one without knowing it?",
        a: "Probably. In Spring, `@Transactional` puts a proxy around your class. That explains a famous bug: if a method calls **another method in the same class**, the call doesn't go through the proxy, so no transaction starts. An ORM uses proxies too, to load related data later.",
      },
      {
        level: "senior",
        q: "What is the danger of a remote proxy?",
        a: "It makes a network call look like a normal method call. But the network can be slow, can fail, and can fail *after* the work was done. If callers don't know, they'll call it 100 times in a loop. Make the cost visible: use timeouts, clear errors, and calls that fetch many items at once.",
      },
      {
        level: "senior",
        q: "Would you put these checks in code or in a separate proxy process?",
        a: "A **sidecar** (such as Envoy) works for every language and gives one place for encryption, retries and metrics. But it adds a little delay and more to run, and it can't see business rules. A common split: network concerns in the sidecar, and *may Riya open this door?* in the code.",
      },
    ],
    tradeoffs: [
      "One place for checks and logs, at the price of one more step on every call.",
      "Callers don't notice it, which is useful until something is slow and nobody knows why.",
      "If only one caller needs the check, a simple `if` is enough.",
    ],
  },
  refactor: [
    {
      title: "Put a SecurityGuard at the door",
      narrative: "Add a `Door` interface. `SecurityGuard` implements it and, for now, simply passes every visitor on to the Apartment.",
      insight: "A pass-through proxy changes nothing yet; it just creates the spot where rules can go.",
      code: "delegate",
      cut: ["a-visitor-apt"],
      add: ["guard", "visitor"],
      wire: ["visitor-guard", "guard-apt"],
    },
    {
      title: "Strangers come through the guard too",
      narrative: "Nobody gets the Apartment directly any more; everyone gets the guard. There's now only one way in.",
      insight: "A rule only works if nobody can go around it.",
      code: "stranger",
      cut: ["stranger"],
    },
    {
      title: "The guard reads the guest list",
      narrative: "The unused guest list moves to the guard, who checks `guestList.contains(visitor)` before opening the door.",
      insight: "The check now protects every visitor, including ones who show up next year.",
      code: "check",
      cut: ["a-apt-list"],
      add: ["list"],
      wire: ["guard-list"],
    },
    {
      title: "The guard keeps a logbook",
      narrative: "Every visit, let in or turned away, is written down by the guard. The Apartment stays a plain door.",
      insight: "*Who came in?* finally has an answer, and the apartment code never changed.",
      code: "log",
      add: ["logbook", "apartment"],
      wire: ["guard-log"],
    },
  ],
};
