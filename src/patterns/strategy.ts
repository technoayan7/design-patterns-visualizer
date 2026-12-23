import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";
import type { IconName } from "../components/flow/icons";

const MODES = ["car", "bike", "walk"] as const;
type Mode = (typeof MODES)[number];

const KM = 5;

interface ModeSpec {
  title: string;
  icon: IconName;
  perKm: number;
  via: string;
}

const SPECS: Record<Mode, ModeSpec> = {
  car: { title: "Car", icon: "truck", perKm: 2, via: "highway" },
  bike: { title: "Bike", icon: "zap", perKm: 4, via: "cycle lane" },
  walk: { title: "Walk", icon: "activity", perKm: 12, via: "park path" },
};

const minutes = (m: Mode) => KM * SPECS[m].perKm;

function stage(s: Scene) {
  s.uml("app", 0, 0, {
    title: "MapsApp",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "trip", value: `Home → Office (${KM} km)` }],
    methods: ["onGo()"],
  });
  s.uml("nav", 0, 0, {
    title: "Navigator",
    stereotype: "class",
    icon: "globe",
    note: "Context",
    props: [{ key: "strategy", value: "Car" }],
    methods: ["setStrategy()", "route()"],
  });
  s.uml("iface", 0, 0, {
    title: "RouteStrategy",
    stereotype: "interface",
    icon: "network",
    methods: ["minutes(km)"],
  });
  for (const m of MODES) {
    s.uml(m, 0, 0, {
      title: SPECS[m].title,
      stereotype: "class",
      icon: SPECS[m].icon,
      props: [
        { key: "speed", value: `${SPECS[m].perKm} min/km` },
        { key: "via", value: SPECS[m].via },
      ],
      methods: ["minutes(km)"],
    });
  }
}

function build(config: PatternConfig): SimStep[] {
  const mode = readString(config, "mode", MODES, "car");
  const other: Mode = mode === "walk" ? "car" : "walk";
  const spec = SPECS[mode];
  const s = new Scene();
  stage(s);

  for (const m of MODES) s.edge(`${m}-iface`, m, "iface", { variant: "inherit" });
  s.step({
    title: "Three ways to get there",
    narrative: "`Car`, `Bike` and `Walk` all answer the same question: *how many minutes for this many km?* Each one answers it its own way.",
    insight: "One shared question, many interchangeable answers: that is a strategy family.",
    code: "iface",
    active: ["iface", "car", "bike", "walk"],
  });

  s.edge("nav-iface", "nav", "iface", { variant: "compose", label: "uses" });
  s.mem("nav.strategy", "→ Car", "ref");
  s.step({
    title: "The Navigator holds one strategy",
    narrative: "The `Navigator` keeps a single field of type `RouteStrategy`. It starts with `Car`, but it has no idea how cars, bikes or feet work.",
    insight: "The Navigator only knows *who* to ask, never *how* the answer is worked out.",
    code: "ctor",
    active: ["nav", "iface"],
  });

  s.edge("app-nav", "app", "nav");
  s.prop("app", "mode", spec.title, "accent");
  s.prop("nav", "strategy", spec.title, "success");
  s.mem("nav.strategy", `→ ${spec.title}`, "ref");
  s.step({
    title: `You tap "${spec.title}"`,
    narrative: `The app calls \`nav.setStrategy(new ${spec.title}())\`. Try the travel-mode picker: only the strategy changes, nothing else.`,
    insight: "Behaviour is chosen at runtime by plugging in an object, not by editing code.",
    code: "set",
    active: ["app", "nav"],
    packet: { edge: "app-nav", label: `setStrategy(${spec.title})`, tone: "success" },
    calls: { nav: "setStrategy()" },
  });

  s.mem("km", KM);
  s.step({
    title: "Ask for the route",
    narrative: `You press **Go**. The app calls \`nav.route(${KM})\` and waits for an answer.`,
    insight: "The app talks to the same Navigator method whatever the travel mode is.",
    code: "route",
    active: ["app", "nav"],
    packet: { edge: "app-nav", label: `route(${KM} km)` },
    calls: { app: "onGo()", nav: "route()" },
  });

  s.step({
    title: "The Navigator passes the question on",
    narrative: `Inside \`route()\` there is no \`if\`. It simply calls \`strategy.minutes(${KM})\`.`,
    insight: "One call replaces a whole if/else ladder.",
    code: "delegate",
    active: ["nav", "iface"],
    packet: { edge: "nav-iface", label: `minutes(${KM})` },
    calls: { nav: "route()", iface: "minutes(km)" },
  });

  s.prop(mode, "answer", `${minutes(mode)} min`, "success");
  s.mem("minutes", minutes(mode), "new");
  s.step({
    title: `${spec.title} does the maths`,
    narrative: `\`${spec.title}\` knows its own speed: ${KM} km × ${spec.perKm} min/km = **${minutes(mode)} min** via the ${spec.via}.`,
    insight: "Each way of travelling lives in its own small class, easy to test alone.",
    code: mode,
    active: [mode, "iface"],
    packet: { edge: `${mode}-iface`, label: `minutes(${KM})`, reverse: true },
    calls: { [mode]: "minutes(km)" },
  });

  s.prop("app", "eta", `${minutes(mode)} min`, "success");
  s.step({
    title: "The answer shows on screen",
    narrative: `The app shows **${KM} km → ${minutes(mode)} min**. It never needed to know how that number was worked out.`,
    insight: "Every strategy returns the same kind of answer, so the screen code never changes.",
    code: "route",
    active: ["app", "nav"],
    packet: { edge: "app-nav", label: `${minutes(mode)} min`, tone: "success", reverse: true },
  });

  const o = SPECS[other];
  s.prop("app", "mode", o.title, "warning");
  s.prop("nav", "strategy", o.title, "warning");
  s.prop(mode, "answer", "—");
  s.mem("nav.strategy", `→ ${o.title}`, "ref");
  s.step({
    title: `Change your mind: ${o.title}`,
    narrative: `Mid-trip you switch to **${o.title}**. One call, \`setStrategy(new ${o.title}())\`, and the Navigator is ready.`,
    insight: "Swapping behaviour at runtime is just swapping an object.",
    code: "switch",
    active: ["app", "nav", other],
    packet: { edge: "app-nav", label: `setStrategy(${o.title})`, tone: "warning" },
    calls: { nav: "setStrategy()" },
  });

  s.prop(other, "answer", `${minutes(other)} min`, "success");
  s.prop("app", "eta", `${minutes(other)} min`, "success");
  s.mem("minutes", minutes(other), "new");
  s.step({
    title: "Same question, new answer",
    narrative: `The same \`route(${KM})\` call now returns **${minutes(other)} min** via the ${o.via}. Adding a \`Bus\` later is one new class.`,
    insight: "New travel modes plug in without touching the Navigator or the app.",
    code: "result",
    active: [other, "iface", "nav"],
    packet: { edge: `${other}-iface`, label: `${minutes(other)} min`, tone: "success" },
    calls: { [other]: "minutes(km)" },
  });

  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const mode = readString(config, "mode", MODES, "car");
  const s = new Scene();
  s.uml("app", 0, 0, {
    title: "MapsApp",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "mode", value: `"${mode}"` }],
    methods: ["onGo()"],
  });
  s.uml("nav", 0, 0, {
    title: "Navigator",
    stereotype: "god",
    icon: "globe",
    tone: "danger",
    props: [
      { key: "if/else", value: "3 branches", tone: "danger" },
      { key: "knows", value: "car, bike, walk" },
    ],
    methods: ["route(mode, km)"],
  });
  s.edge("app-nav-chaos", "app", "nav", { variant: "chaos", label: "mode string" });
  s.mem("nav", "one big route()", "error");

  s.step({
    title: "One method knows every mode",
    narrative: "`route(mode, km)` is a ladder: `if (mode == \"car\") … else if (\"bike\") … else if (\"walk\") …`.",
    insight: "Every travel rule lives in the same method, so they can all break each other.",
    code: "ifs",
    active: ["nav"],
  });
  s.step({
    title: `Climb the ladder to "${mode}"`,
    narrative: `The app sends the text \`"${mode}"\`. The method checks branch after branch until it finds a match.`,
    insight: "The caller passes a magic string, and a typo is only caught when the app runs.",
    code: mode,
    active: ["app", "nav"],
    packet: { edge: "app-nav-chaos", label: `route("${mode}", ${KM})`, tone: "danger" },
    calls: { nav: "route(mode, km)" },
  });
  s.prop("app", "eta", `${minutes(mode)} min`);
  s.step({
    title: "It works… for now",
    narrative: `The answer comes back: **${minutes(mode)} min**. Fine today, with three modes.`,
    insight: "The trouble is not today's code, it is the next change.",
    code: mode,
    active: ["app", "nav"],
    packet: { edge: "app-nav-chaos", label: `${minutes(mode)} min`, reverse: true },
  });
  s.uml("bus", 0, 0, {
    title: "Bus",
    stereotype: "class",
    icon: "truck",
    ghost: true,
    tone: "danger",
    props: [{ key: "status", value: "needs branch #4", tone: "danger" }],
  });
  s.edge("nav-bus", "nav", "bus", { variant: "chaos" });
  s.prop("nav", "if/else", "4 branches?", "danger");
  s.step({
    title: "Your boss wants a Bus mode",
    narrative: "To add Bus you must reopen `route()`, add another `else if`, and retest car, bike and walk too.",
    insight: "Every new mode edits the same method, so old modes keep getting retested and re-broken.",
    code: "todo",
    active: ["nav", "bus"],
    packet: { edge: "nav-bus", label: "else if (\"bus\")?", tone: "danger" },
  });
  s.prop("app", "eta", "unknown mode", "danger");
  s.mem("result", "unknown mode: bus", "error");
  s.step({
    title: "Bus slips through the cracks",
    narrative: "Someone ships the Bus button before the branch exists. `route(\"bus\", 5)` falls off the ladder: **unknown mode**.",
    insight: "Nothing forced the new mode to be handled, so the bug reached the user.",
    code: "bus",
    active: ["app", "nav"],
    packet: { edge: "app-nav-chaos", label: "route(\"bus\", 5)", tone: "danger" },
  });
  return s.steps;
}

export const strategy: PatternDefinition = {
  id: "strategy",
  name: "Strategy",
  category: "behavioral",
  tagline: "Car, bike or walk: swap how the route is worked out",
  intent: "Put each way of doing a job (driving, cycling, walking) in its own small class with the same method, and let the main object hold one of them. You can swap it at any time without changing the main object.",
  defaultConfig: { mode: "car" },
  controls: [
    {
      type: "select",
      key: "mode",
      label: "Travel mode",
      options: [
        { value: "car", label: "Car", icon: "truck" },
        { value: "bike", label: "Bike", icon: "zap" },
        { value: "walk", label: "Walk", icon: "activity" },
      ],
    },
  ],
  build,
  preview: { nodes: [[10, 30], [36, 30], [62, 30], [88, 12], [88, 30], [88, 48]], edges: [[0, 1], [1, 2], [3, 2], [4, 2], [5, 2]] },
  layout: "auto",
  snippets: () => import("./snippets/strategy"),
  anti: {
    title: "One big if/else for every travel mode",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "There are several ways to do the same job and the user (or the situation) picks one, like travel modes in a maps app.",
      "An `if/else` on a mode or type keeps growing every time a new option is added.",
      "You want to test each option on its own, without the others in the way.",
    ],
    avoidWhen: [
      "There are only two options and they almost never change: a simple `if` is easier to read.",
      "The options differ only by a number (like speed), not by behaviour: pass the number instead.",
      "Your language has functions as values: passing a small function is often enough.",
    ],
    related: [
      { id: "state", note: "Looks the same, but a State swaps *itself* as things change; a Strategy is picked from outside." },
      { id: "templateMethod", note: "Template Method changes a few steps by subclassing; Strategy swaps the whole job by plugging in an object." },
      { id: "factory", note: "A factory is a handy place to turn the text \"bike\" into `new Bike()`." },
      { id: "solid", note: "Strategy is the **O** and the **D** of SOLID: add a new class, and depend on the interface." },
    ],
  },
  interview: {
    pitch:
      "Strategy puts **each way of doing a job** in its own class with the same method, so you can swap them. The `Navigator` holds one `RouteStrategy`. It calls `minutes(km)` and doesn't know if it's `Car`, `Bike` or `Walk`. Adding a bus is one new class, not another `else if`.",
    followUps: [
      {
        level: "beginner",
        q: "How do you switch from car to bike?",
        a: "Call `setStrategy(new Bike())`. The navigator's own code stays the same. The next time it asks for `minutes(5)`, the bike answers.",
      },
      {
        level: "beginner",
        q: "What was the problem with the `if/else` ladder?",
        a: "Every new travel mode means opening the same method and testing all modes again. And if someone adds the *Bus* button but forgets the branch, users see *unknown mode*.",
      },
      {
        level: "experienced",
        q: "Do you always need classes for this?",
        a: "No. If the strategy is only **one function**, pass a function. Sorting with a custom comparison is exactly that. Use a class when the option also needs its own **data** or more than one method.",
      },
      {
        level: "experienced",
        q: "Strategy vs Template Method?",
        a: "**Strategy** swaps the **whole job** by plugging in an object, even while the program is running. **Template Method** fixes the steps in a base class, and subclasses change **some** of them. Strategy uses **composition**, and Template Method uses **inheritance**.",
      },
      {
        level: "senior",
        q: "How would you roll out a new pricing strategy safely?",
        a: "Run it next to the old one first. Users get the old price, and you **log both** and compare. Then turn it on for 1% of users with a **feature flag** and watch the numbers. Keep the old one ready, so going back is one switch.",
      },
      {
        level: "senior",
        q: "Strategies need different inputs. How do you design the interface?",
        a: "`Bus` needs a timetable, but `Walk` doesn't. Don't keep adding parameters to `minutes()`. Give each strategy what it needs in its **constructor**, and pass only the shared facts, such as start, end and time. If the inputs have almost nothing in common, they may not be the same job.",
      },
    ],
    tradeoffs: [
      "Options are easy to add and test alone, but there are more small classes.",
      "Someone still has to choose the right strategy, so the caller must know they exist.",
      "For two options that never change, an `if` is easier to read.",
    ],
  },
  refactor: [
    {
      title: "Name the shared question",
      narrative: "Create a `RouteStrategy` interface with one method: `minutes(km)`. Every branch of the ladder answers exactly this.",
      insight: "Finding the one question all branches answer is the first step out of the if/else.",
      code: "iface",
      add: ["iface"],
    },
    {
      title: "Move each branch into its own class",
      narrative: "The car branch becomes `Car`, the bike branch `Bike`, the walk branch `Walk`. Each one implements `minutes(km)`.",
      insight: "Small classes can be read, tested and changed one at a time.",
      code: "car",
      add: ["car", "bike", "walk"],
      wire: ["car-iface", "bike-iface", "walk-iface"],
    },
    {
      title: "The Navigator just asks its strategy",
      narrative: "`route()` loses its ladder and becomes one line: `strategy.minutes(km)`. The ghost Bus branch is gone; Bus will be a new class.",
      insight: "The Navigator knows *who* to ask, the strategy knows *how*.",
      code: "delegate",
      cut: ["bus"],
      add: ["nav"],
      wire: ["nav-iface"],
    },
    {
      title: "The app sets the mode once",
      narrative: "Instead of sending a magic string every time, the app calls `setStrategy(new Bike())` when you tap a mode.",
      insight: "The choice is made once at the edge; everything after it just works.",
      code: "set",
      cut: ["app-nav-chaos"],
      add: ["app"],
      wire: ["app-nav"],
    },
  ],
};
