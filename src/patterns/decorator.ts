import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";
import type { IconName } from "../components/flow/icons";

/** Wrapping order: Milk goes on first (innermost), Whipped cream last (outermost). */
const ADDONS = ["milk", "sugar", "cream"] as const;
type AddOn = (typeof ADDONS)[number];

const SPEC: Record<AddOn, { title: string; label: string; price: number; icon: IconName }> = {
  milk: { title: "Milk", label: "Milk", price: 20, icon: "package" },
  sugar: { title: "Sugar", label: "Sugar", price: 5, icon: "sparkles" },
  cream: { title: "WhippedCream", label: "Whipped cream", price: 30, icon: "layers" },
};

const BASE = 100;
const rs = (n: number) => `₹${n}`;

function build(config: PatternConfig): SimStep[] {
  const on = ADDONS.filter((a) => readBool(config, a, true));
  const outerFirst = [...on].reverse();
  const s = new Scene();

  s.uml("customer", 0, 0, {
    title: "Customer",
    stereotype: "client",
    icon: "cart",
    props: [{ key: "order", value: "—" }, { key: "bill", value: "—" }],
    methods: ["order()"],
  });
  for (const a of outerFirst) {
    s.uml(a, 0, 0, {
      title: SPEC[a].title,
      stereotype: "class",
      icon: SPEC[a].icon,
      note: `wraps a Drink · +${rs(SPEC[a].price)}`,
      props: [{ key: "price so far", value: "—" }],
      methods: ["cost()", "name()"],
    });
  }
  s.uml("coffee", 0, 0, {
    title: "Coffee",
    stereotype: "class",
    icon: "box",
    note: "the plain drink",
    props: [{ key: "price", value: rs(BASE) }],
    methods: ["cost()", "name()"],
  });
  const chain = ["customer", ...outerFirst, "coffee"];
  for (let i = 0; i < chain.length - 1; i++) {
    s.edge(`e-${chain[i]}`, chain[i], chain[i + 1], { variant: i === 0 ? "call" : "compose", label: i === 0 ? "cost()" : "inner" });
  }

  const recipe = on.reduce((inner, a) => `${SPEC[a].title}(${inner})`, "Coffee()");
  s.prop("customer", "order", on.length ? on.map((a) => SPEC[a].label).join(", ") : "plain");
  s.mem("order", recipe, "new");
  s.step({
    title: on.length ? `Wrap the coffee in ${on.length} add-on${on.length > 1 ? "s" : ""}` : "Just a plain coffee",
    narrative: on.length
      ? `The order is built like a set of boxes: \`${recipe}\`. Each add-on holds the drink inside it.`
      : "No add-ons ticked, so the order is just `Coffee()`. Tick some add-ons to wrap it.",
    insight: "You build the combination at runtime instead of writing a class for it.",
    code: "compose",
    active: ["customer", ...on],
  });

  const firstHop = chain[1];
  s.step({
    title: "Customer asks: how much?",
    narrative: `The customer calls \`cost()\` on the outermost layer (${firstHop === "coffee" ? "Coffee" : SPEC[firstHop as AddOn].title}). It doesn't know or care how many layers are inside.`,
    insight: "Every layer is a `Drink`, so the customer treats them all the same.",
    code: "ask",
    active: ["customer", firstHop],
    packet: { edge: "e-customer", label: "cost()" },
    calls: { customer: "order()", [firstHop]: "cost()" },
  });

  let total = BASE;
  s.mem("price", rs(total), "value");
  s.step({
    title: "The plain coffee answers first",
    narrative: `The call travels down to the middle. The plain \`Coffee\` says **${rs(BASE)}**.`,
    insight: "The core drink knows nothing about milk, sugar or cream.",
    code: "base",
    active: ["coffee"],
    calls: { coffee: "cost()" },
  });

  on.forEach((a, i) => {
    const before = total;
    total += SPEC[a].price;
    s.prop(a, "price so far", `${rs(before)} → ${rs(total)}`, "success");
    s.mem("price", rs(total), "new");
    const innerId = i === 0 ? "coffee" : on[i - 1];
    s.step({
      title: `${SPEC[a].label} adds ${rs(SPEC[a].price)}`,
      narrative: `\`${SPEC[a].title}\` takes the price from inside (${rs(before)}) and adds its own ${rs(SPEC[a].price)}: **${rs(total)}**.`,
      insight: "Each wrapper does one small job, then passes the answer outward.",
      code: a,
      active: [a, innerId],
      packet: { edge: `e-${a}`, label: rs(before), tone: "success", reverse: true },
      calls: { [a]: "cost()" },
    });
  });

  const name = ["Coffee", ...on.map((a) => SPEC[a].label)].join(" + ");
  s.prop("customer", "bill", rs(total), "success");
  s.mem("receipt", `${name} = ${rs(total)}`, "new");
  s.step({
    title: `Bill: ${rs(total)}`,
    narrative: `The receipt reads **${name} = ${rs(total)}**. Three small add-on classes can make all 8 combinations.`,
    insight: "With wrappers, a new topping is one new class, not double the classes.",
    code: "print",
    active: ["customer", ...chain.slice(1)],
    packet: { edge: "e-customer", label: rs(total), tone: "success", reverse: true },
  });
  return s.steps;
}

const COMBOS: Array<{ id: string; has: AddOn[]; price: number }> = [
  { id: "Coffee", has: [], price: 100 },
  { id: "CoffeeWithMilk", has: ["milk"], price: 120 },
  { id: "CoffeeWithSugar", has: ["sugar"], price: 105 },
  { id: "CoffeeWithMilkAndSugar", has: ["milk", "sugar"], price: 125 },
  { id: "CoffeeWithEverything", has: ["milk", "sugar", "cream"], price: 155 },
];

function buildAnti(config: PatternConfig): SimStep[] {
  const on = ADDONS.filter((a) => readBool(config, a, true));
  const match = COMBOS.find((c) => c.has.length === on.length && c.has.every((a) => on.includes(a)));
  const s = new Scene();
  for (const c of COMBOS) {
    s.uml(c.id, 0, 0, {
      title: c.id,
      stereotype: c.has.length ? "god" : "class",
      icon: "box",
      tone: c.has.length ? "danger" : undefined,
      props: [{ key: "cost()", value: `${rs(c.price)}` }],
      methods: ["cost()"],
    });
    if (c.has.length) s.edge(`inh-${c.id}`, c.id, "Coffee", { variant: "inherit" });
  }
  s.mem("classes", "5 (and counting)", "error");
  s.step({
    title: "One class per combination",
    narrative: "A beginner writes a new class for every order: `CoffeeWithMilk`, `CoffeeWithSugar`, `CoffeeWithMilkAndSugar`…",
    insight: "3 add-ons already means 8 possible combinations.",
    code: "explode",
    active: COMBOS.map((c) => c.id),
  });

  s.step({
    title: match ? `Your order needs ${match.id}` : "Your order has no class yet",
    narrative: match
      ? `Your ticked add-ons map to \`${match.id}\`. It works, but only because someone wrote that exact class.`
      : "Nobody wrote a class for this mix of add-ons. Someone has to add **another** class before you can order it.",
    insight: "The menu is frozen into class names.",
    code: "pick",
    active: match ? [match.id] : ["Coffee"],
  });

  const withMilk = COMBOS.filter((c) => c.has.includes("milk")).map((c) => c.id);
  s.edge("dup-1", "CoffeeWithMilk", "CoffeeWithMilkAndSugar", { variant: "chaos", label: "copy" });
  s.edge("dup-2", "CoffeeWithMilkAndSugar", "CoffeeWithEverything", { variant: "chaos", label: "copy" });
  for (const id of withMilk) s.prop(id, "milk price", "₹20 → ₹25 ?", "danger");
  s.mem("files to edit", String(withMilk.length), "error");
  s.step({
    title: "Milk gets pricier",
    narrative: `Milk goes from ₹20 to ₹25. The +20 is copied into **${withMilk.length} classes**, and you must find and fix every one.`,
    insight: "Copy-paste means one change becomes many changes.",
    code: "price-change",
    active: withMilk,
    packet: { edge: "dup-1", label: "fix me too", tone: "danger" },
  });

  s.uml("caramel", 0, 0, {
    title: "+8 Caramel classes",
    stereotype: "god",
    icon: "boxes",
    ghost: true,
    tone: "danger",
    props: [{ key: "total classes", value: "16", tone: "danger" }],
    methods: ["cost()"],
  });
  s.edge("explode", "CoffeeWithEverything", "caramel", { variant: "chaos", label: "×2" });
  s.mem("classes", "16", "error");
  s.step({
    title: "Add caramel → 16 classes",
    narrative: "The shop adds caramel. Every old combination now needs a caramel version, so the class count **doubles**.",
    insight: "Classes multiply with each topping. Wrappers would need just one new class.",
    code: "new-topping",
    active: ["caramel", "CoffeeWithEverything"],
    packet: { edge: "explode", label: "×2", tone: "danger" },
  });
  return s.steps;
}

export const decorator: PatternDefinition = {
  id: "decorator",
  name: "Decorator",
  category: "structural",
  tagline: "Add-ons wrapped around a coffee",
  intent: "Add extra features to an object by wrapping it, layer by layer, without changing its class. Like a coffee: wrap it in milk, then sugar, then cream, and the price grows with each layer.",
  defaultConfig: { milk: true, sugar: true, cream: true },
  controls: [
    { type: "toggle", key: "milk", label: "Milk +₹20", icon: "package" },
    { type: "toggle", key: "sugar", label: "Sugar +₹5", icon: "sparkles" },
    { type: "toggle", key: "cream", label: "Whipped cream +₹30", icon: "layers" },
  ],
  build,
  layout: "auto",
  preview: { nodes: [[8, 30], [30, 30], [52, 30], [74, 30], [94, 30]], edges: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  snippets: () => import("./snippets/decorator"),
  anti: {
    title: "a class for every combination",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Extras can be mixed freely (milk, sugar, cream) and a class per mix would explode.",
      "You want to pick the extras at runtime, from what the user ticks.",
      "You want to add a new extra without touching the existing classes.",
    ],
    avoidWhen: [
      "There are only one or two fixed options: a simple flag is easier.",
      "Order matters and is easy to get wrong; many layers can also be hard to debug.",
    ],
    related: [
      { id: "proxy", note: "Same shape, but a proxy *controls access*; a decorator *adds features* and can stack." },
      { id: "composite", note: "A composite holds many children; a decorator wraps exactly one." },
      { id: "chain", note: "A chain can stop early; a decorator always passes the call inward." },
    ],
  },
  interview: {
    pitch:
      "Decorator adds features by **wrapping an object in layers**. Each layer has the same shape as the thing inside. A plain coffee has a `cost()`. `Milk` wraps it, asks the inner drink for its cost and adds ₹20. You can stack milk, sugar and cream in any mix, with one class per extra instead of one class per combination.",
    followUps: [
      {
        level: "beginner",
        q: "How is the final price worked out?",
        a: "The outer layer asks the layer inside, which asks the next one, down to the plain coffee. Then the answer travels back out, and each layer adds its own part.",
      },
      {
        level: "beginner",
        q: "Why not use a subclass for each mix?",
        a: "Because the number **doubles** with each extra. Three extras already give 8 mixes, and four give 16. With wrappers, a new extra is just one new class.",
      },
      {
        level: "experienced",
        q: "Decorator vs Proxy? They look the same.",
        a: "They have the same shape but a different purpose. A **decorator** adds something, and you often stack several. A **proxy** controls access to the real object, for example by checking who may call it. The caller usually picks decorators, but often doesn't know a proxy is there.",
      },
      {
        level: "experienced",
        q: "Does the order of layers matter?",
        a: "For milk and sugar, no. For real code, often yes. Compressing and then encrypting works well. The other way round saves almost nothing, because encrypted data doesn't compress. When the order matters, build the stack in **one place**.",
      },
      {
        level: "senior",
        q: "You wrap a service call with retry, timeout, logging and caching. In what order?",
        a: "Usually cache on the outside, so a hit skips everything. Then retry, with the timeout **inside** it, so each try gets its own limit. Add one total limit on the outside too, or the tries add up. Logging outside retry shows one line per request, and inside it shows each try.",
      },
      {
        level: "senior",
        q: "What gets hard when there are many layers?",
        a: "**Debugging**: a stack trace runs through ten wrappers. **Identity**: the wrapped object is not `==` to the original. **Missing methods**: an extra method on the inner object is hidden by the wrappers. Keep stacks short, name the layers clearly, and log which ones are active.",
      },
    ],
    tradeoffs: [
      "You can mix extras freely when the program runs, but many small wrapper objects are harder to debug.",
      "Existing classes stay untouched, but every wrapper must support the full interface.",
      "For one or two fixed options, a simple flag is easier.",
    ],
  },
  refactor: [
    {
      title: "Keep only the plain `Coffee`",
      narrative: "`Coffee` stays as the simple core drink. The combo class with *everything* (and the planned caramel copies) is deleted first.",
      insight: "The core should do one thing: be a coffee.",
      code: "base",
      cut: ["caramel", "CoffeeWithEverything", "Coffee"],
      add: ["coffee"],
    },
    {
      title: "Turn milk into a wrapper",
      narrative: "`CoffeeWithMilk` becomes `Milk`, which holds any drink inside and adds ₹20.",
      insight: "The milk price now lives in exactly one place.",
      code: "milk",
      cut: ["CoffeeWithMilk"],
      add: ["milk"],
      wire: ["e-milk"],
    },
    {
      title: "Same for sugar",
      narrative: "`CoffeeWithSugar` and `CoffeeWithMilkAndSugar` collapse into one `Sugar` wrapper.",
      insight: "Milk-and-sugar is now just `Sugar(Milk(Coffee()))`, no special class.",
      code: "sugar",
      cut: ["CoffeeWithSugar", "CoffeeWithMilkAndSugar"],
      add: ["sugar"],
      wire: ["e-sugar"],
    },
    {
      title: "Cream on top, customer orders",
      narrative: "Add a `WhippedCream` wrapper and let the customer build the order. Caramel later is one more small class.",
      insight: "3 wrappers cover all 8 combinations.",
      code: "compose",
      add: ["cream", "customer"],
      wire: ["e-cream", "e-customer"],
    },
  ],
};
