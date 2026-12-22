import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const DRINKS = ["tea", "coffee"] as const;
type Drink = (typeof DRINKS)[number];

const SPECS: Record<Drink, { title: string; brew: string; extras: string }> = {
  tea: { title: "Tea", brew: "steep tea bag", extras: "add lemon" },
  coffee: { title: "Coffee", brew: "drip coffee", extras: "add milk" },
};

function build(config: PatternConfig): SimStep[] {
  const drink = readString(config, "drink", DRINKS, "tea");
  const noExtras = readBool(config, "noExtras");
  const spec = SPECS[drink];
  const s = new Scene();

  s.uml("customer", 0, 0, {
    title: "Customer",
    stereotype: "client",
    icon: "message",
    props: [{ key: "order", value: spec.title }],
    methods: ["order()"],
  });
  s.uml("drink", 0, 0, {
    title: "HotDrink",
    stereotype: "abstract",
    icon: "layers",
    note: "make() is the fixed recipe",
    props: [{ key: "step", value: "—" }],
    methods: ["make()", "brew()", "addExtras()", "wantsExtras()"],
  });
  for (const d of DRINKS) {
    s.uml(d, 0, 0, {
      title: SPECS[d].title,
      stereotype: "class",
      icon: d === "tea" ? "sparkles" : "zap",
      props: [
        { key: "brew", value: SPECS[d].brew },
        { key: "extras", value: SPECS[d].extras },
      ],
      methods: ["brew()", "addExtras()"],
    });
    s.edge(`${d}-drink`, d, "drink", { variant: "inherit" });
  }
  s.uml("cup", 0, 0, {
    title: "Cup",
    stereotype: "class",
    icon: "box",
    props: [{ key: "inside", value: "empty" }],
  });
  s.edge("cust-drink", "customer", "drink", { label: "make()" });
  s.edge("drink-cup", "drink", "cup", { label: "fills" });

  s.step({
    title: "One recipe, two drinks",
    narrative: "`HotDrink.make()` is the recipe every drink follows: **boil → brew → pour → extras**. `Tea` and `Coffee` only fill in the gaps.",
    insight: "The order of steps is written once, so no drink can skip or reorder one.",
    code: "make",
    active: ["drink", "tea", "coffee"],
  });

  s.mem("drink", `${spec.title}`, "new");
  s.step({
    title: `Customer orders ${spec.title}`,
    narrative: `The customer calls \`new ${spec.title}().make()\`. They don't care which steps are shared and which are special.`,
    insight: "Callers use one method, `make()`, for every drink.",
    code: "order",
    active: ["customer", "drink"],
    packet: { edge: "cust-drink", label: "make()" },
    calls: { customer: "order()", drink: "make()" },
  });

  s.prop("drink", "step", "1. boil", "accent");
  s.prop("cup", "inside", "hot water");
  s.mem("cup", "boil water");
  s.step({
    title: "Step 1: boil water (shared)",
    narrative: "Boiling water is the same for every drink, so it lives in `HotDrink` and nobody copies it.",
    insight: "Shared steps live in one place: fix them once and every drink gets the fix.",
    code: "boil",
    active: ["drink", "cup"],
    packet: { edge: "drink-cup", label: "boil water" },
    calls: { drink: "make()" },
  });

  s.prop("drink", "step", "2. brew", "accent");
  s.prop("cup", "inside", spec.brew, "success");
  s.mem("cup", `boil water, ${spec.brew}`);
  s.step({
    title: `Step 2: brew (${spec.title}'s own way)`,
    narrative: `\`make()\` calls \`brew()\`, which \`${spec.title}\` fills in: **${spec.brew}**.`,
    insight: "The recipe calls the gap; the subclass decides what goes in it.",
    code: `${drink}-brew`,
    active: ["drink", drink],
    packet: { edge: `${drink}-drink`, label: "brew()", reverse: true },
    calls: { drink: "brew()", [drink]: "brew()" },
  });

  s.prop("drink", "step", "3. pour", "accent");
  s.mem("cup", `boil water, ${spec.brew}, pour`);
  s.step({
    title: "Step 3: pour (shared)",
    narrative: "Back in `HotDrink`, the drink is poured into the cup. Again, same for tea and coffee.",
    insight: "Control always returns to the recipe between steps.",
    code: "pour",
    active: ["drink", "cup"],
    packet: { edge: "drink-cup", label: "pour" },
    calls: { drink: "make()" },
  });

  s.prop("drink", "step", "4. extras?", "warning");
  s.prop("drink", "wantsExtras", noExtras ? "false" : "true", noExtras ? "warning" : "success");
  s.step({
    title: "Step 4: ask the hook",
    narrative: noExtras
      ? "The customer said **no extras**, so this drink overrides the hook `wantsExtras()` to return `false`."
      : "`wantsExtras()` is a *hook*: it returns `true` by default, so extras will be added. Toggle **No extras** to change it.",
    insight: "A hook is an optional gap with a sensible default; subclasses override it only if they need to.",
    code: noExtras ? "no-extras" : "hook",
    active: ["drink", drink],
    calls: { drink: "wantsExtras()" },
  });

  if (noExtras) {
    s.prop("cup", "inside", `${spec.brew} (plain)`, "success");
    s.step({
      title: "Extras skipped",
      narrative: `The \`if (wantsExtras())\` check is false, so \`addExtras()\` never runs. Plain ${spec.title.toLowerCase()} it is.`,
      insight: "The recipe stays the same; only a yes/no answer changed the result.",
      code: "extras",
      active: ["drink", "cup"],
    });
  } else {
    s.prop("cup", "inside", `${spec.brew} + ${spec.extras.replace("add ", "")}`, "success");
    s.mem("cup", `boil water, ${spec.brew}, pour, ${spec.extras}`);
    s.step({
      title: `Extras: ${spec.extras}`,
      narrative: `\`make()\` calls \`addExtras()\`, and \`${spec.title}\` answers **${spec.extras}**.`,
      insight: "Each drink adds only what makes it special.",
      code: `${drink}-extras`,
      active: ["drink", drink, "cup"],
      packet: { edge: `${drink}-drink`, label: "addExtras()", reverse: true },
      calls: { drink: "addExtras()", [drink]: "addExtras()" },
    });
  }

  s.prop("drink", "step", "done", "success");
  s.prop("customer", "got", `${spec.title} ☕`, "success");
  s.step({
    title: "Drink served",
    narrative: `The customer gets their ${spec.title.toLowerCase()}. Switch to the other drink: the same four steps run, only the special ones change.`,
    insight: "Adding hot chocolate means writing two small methods, not a whole new recipe.",
    code: "order",
    active: ["customer", "drink"],
    packet: { edge: "cust-drink", label: `${spec.title} ready`, tone: "success", reverse: true },
  });

  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const drink = readString(config, "drink", DRINKS, "tea");
  const s = new Scene();
  s.uml("customer", 0, 0, { title: "Customer", stereotype: "client", icon: "message", methods: ["order()"] });
  s.uml("tea", 0, 0, {
    title: "Tea",
    stereotype: "class",
    icon: "sparkles",
    tone: "danger",
    props: [{ key: "recipe", value: "boil, steep, pour, lemon" }],
    methods: ["make()"],
  });
  s.uml("coffee", 0, 0, {
    title: "Coffee",
    stereotype: "class",
    icon: "zap",
    tone: "danger",
    props: [{ key: "recipe", value: "boil, drip, pour, milk" }],
    methods: ["make()"],
  });
  s.uml("cup", 0, 0, { title: "Cup", stereotype: "class", icon: "box", props: [{ key: "inside", value: "empty" }] });
  s.edge("cust-tea", "customer", "tea", { variant: "chaos" });
  s.edge("cust-coffee", "customer", "coffee", { variant: "chaos" });
  s.edge("tea-cup", "tea", "cup", { variant: "chaos", label: "boil + pour" });
  s.edge("coffee-cup", "coffee", "cup", { variant: "chaos", label: "boil + pour" });
  s.mem("copies of the recipe", 2, "error");

  s.step({
    title: "Two full recipes",
    narrative: "`Tea.make()` writes out every step: boil, steep, pour, lemon. Easy enough.",
    insight: "Writing the whole recipe in one class feels simple at first.",
    code: "tea-boil",
    active: ["tea"],
  });
  s.step({
    title: "Coffee is a copy-paste",
    narrative: "`Coffee.make()` was copied from Tea and edited. Boil and pour now exist in **two places**.",
    insight: "Copied steps have to be fixed twice, and someone always forgets one.",
    code: "coffee-boil",
    active: ["coffee", "tea"],
  });
  s.prop("coffee", "recipe", "boil, drip, milk", "danger");
  s.step({
    title: "The copies drift apart",
    narrative: "Someone tidies up `Coffee.make()` and deletes the pour line by mistake. Tea is fine, so nobody notices.",
    insight: "Nothing forces both drinks to follow the same order of steps.",
    code: "drift",
    active: ["coffee"],
  });
  s.prop("cup", "inside", drink === "tea" ? "tea + lemon" : "nothing!", drink === "tea" ? undefined : "danger");
  s.mem("result", drink === "tea" ? "boil, steep, pour, lemon" : "boil, drip, add milk (never poured)", drink === "tea" ? "value" : "error");
  s.step({
    title: drink === "tea" ? "Tea still works…" : "Coffee never reaches the cup",
    narrative:
      drink === "tea"
        ? "Tea comes out right, but switch the drink to **Coffee** to see the copy that drifted."
        : "The customer gets milk added to coffee that was **never poured**. The bug lives in only one of the two copies.",
    insight: "Copy-paste bugs hide in whichever copy you are not looking at.",
    code: drink === "tea" ? "order" : "bug",
    active: ["customer", drink, "cup"],
    packet: { edge: `${drink}-cup`, label: drink === "tea" ? "pour" : "no pour!", tone: "danger" },
  });
  return s.steps;
}

export const templateMethod: PatternDefinition = {
  id: "templateMethod",
  name: "Template Method",
  category: "behavioral",
  tagline: "One recipe for every hot drink; tea and coffee fill the gaps",
  intent: "Write the steps of a job once in a base class (boil, brew, pour, add extras), and let subclasses fill in only the steps that differ. The order of steps never changes.",
  defaultConfig: { drink: "tea", noExtras: false },
  controls: [
    {
      type: "select",
      key: "drink",
      label: "Drink",
      options: [
        { value: "tea", label: "Tea", icon: "sparkles" },
        { value: "coffee", label: "Coffee", icon: "zap" },
      ],
    },
    { type: "toggle", key: "noExtras", label: "No extras", icon: "minimize" },
  ],
  build,
  preview: { nodes: [[10, 30], [40, 30], [72, 14], [72, 46], [40, 54]], edges: [[0, 1], [2, 1], [3, 1], [1, 4]] },
  layout: "auto",
  snippets: () => import("./snippets/templateMethod"),
  anti: {
    title: "Copy-pasted recipes that drift apart",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Several things follow the same steps in the same order and differ in only one or two of them, like making tea and coffee.",
      "You keep copy-pasting a whole method just to change a couple of lines.",
      "You want to guarantee the order of steps (like a sign-up flow) while letting each case add its own touch.",
    ],
    avoidWhen: [
      "The steps themselves change order or number from case to case: the fixed recipe will fight you.",
      "You would need many levels of subclasses: pass small objects or functions in instead (Strategy).",
      "There is only one version of the job: a plain method is enough.",
    ],
    related: [
      { id: "strategy", note: "Strategy swaps the whole job by plugging in an object; Template Method swaps a few steps by subclassing." },
      { id: "factory", note: "A factory method is often one of the gaps a template method leaves for subclasses." },
      { id: "builder", note: "Builder also goes step by step, but the caller chooses the steps; here the base class fixes them." },
    ],
  },
  interview: {
    pitch:
      "Template Method writes the **steps of a job once** in a base class and lets subclasses fill in the gaps. `HotDrink.make()` always does boil, brew, pour, extras. `Tea` and `Coffee` only write `brew()` and `addExtras()`. The order is fixed, so nobody can forget to pour.",
    followUps: [
      {
        level: "beginner",
        q: "Which steps belong in the base class?",
        a: "The ones that are the same for every drink: boiling and pouring. The steps that differ, brewing and extras, are left to `Tea` and `Coffee`.",
      },
      {
        level: "beginner",
        q: "What goes wrong when you copy and paste the method instead?",
        a: "Boil and pour now exist in two places. Someone edits one and breaks it, or fixes a bug in tea and forgets coffee. The copies slowly drift apart.",
      },
      {
        level: "experienced",
        q: "What is a \"hook\"?",
        a: "A step with a **default** that a subclass may change but doesn't have to. `addExtras()` can do nothing by default, so a plain black coffee writes no code for it. An **abstract** step is different: every subclass must write it.",
      },
      {
        level: "experienced",
        q: "How do you stop a subclass from changing the order?",
        a: "Mark the main method so it can't be overridden, such as `final` in Java. Python has no hard rule, so you rely on naming and review. Go and Rust don't have class inheritance. There you pass in the steps through an interface or a trait.",
      },
      {
        level: "senior",
        q: "Why do many teams prefer Strategy over Template Method?",
        a: "**Inheritance** ties classes closely together. A change in `HotDrink` can break every drink, and this is called the **fragile base class** problem. A class can also usually have only one parent. With Strategy, you pass in the steps as objects, so you can mix and test them alone.",
      },
      {
        level: "senior",
        q: "You own a base class used by 30 teams. How do you add a step?",
        a: "Add it as a **hook that does nothing** by default, so nobody breaks. Write down when it runs and what it may do. Never quietly change the order or meaning of old steps, because someone depends on it. For big changes, publish a second base class and help teams move.",
      },
    ],
    tradeoffs: [
      "Shared steps live in one place, but every subclass depends on the base class.",
      "The order is guaranteed, which is good until one case really needs another order.",
      "You must read two classes to understand one drink.",
    ],
  },
  refactor: [
    {
      title: "Pull the shared recipe up into `HotDrink`",
      narrative: "Create an abstract `HotDrink` with `make()`: boil, brew, pour, extras. Boil and pour now live only here.",
      insight: "Write the common steps once, and the copies can no longer drift.",
      code: "make",
      cut: ["tea-cup", "coffee-cup"],
      add: ["drink"],
      wire: ["drink-cup"],
    },
    {
      title: "Tea keeps only what is special",
      narrative: "`Tea` extends `HotDrink` and keeps just `brew()` (steep the bag) and `addExtras()` (lemon).",
      insight: "The subclass shrinks to the lines that make it different.",
      code: "tea-brew",
      add: ["tea"],
      wire: ["tea-drink"],
    },
    {
      title: "Coffee does the same",
      narrative: "`Coffee` keeps `brew()` (drip) and `addExtras()` (milk). It can no longer forget to pour, because pouring is not its job.",
      insight: "The bug from the copy-paste version simply cannot happen any more.",
      code: "coffee-brew",
      add: ["coffee"],
      wire: ["coffee-drink"],
    },
    {
      title: "The customer just calls `make()`",
      narrative: "The customer asks any `HotDrink` to `make()` itself, without knowing which steps are shared.",
      insight: "One entry point for every drink keeps the calling code tiny.",
      code: "order",
      cut: ["cust-tea", "cust-coffee"],
      add: ["customer"],
      wire: ["cust-drink"],
    },
  ],
};
