import { Scene, readList } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const DISHES = ["pizza", "burger", "biryani"] as const;
type DishKind = (typeof DISHES)[number];

const MENU: Record<DishKind, { kitchen: string; dish: string; price: number }> = {
  pizza: { kitchen: "PizzaKitchen", dish: "Pizza", price: 250 },
  burger: { kitchen: "BurgerKitchen", dish: "Burger", price: 120 },
  biryani: { kitchen: "BiryaniKitchen", dish: "Biryani", price: 180 },
};

function build(config: PatternConfig): SimStep[] {
  const orders = readList(config, "orders", DISHES).slice(0, 4);
  const s = new Scene();

  s.uml("app", 0, 0, {
    title: "FoodApp",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "orders", value: "0" }, { key: "bill", value: "₹0" }],
    methods: ["main()"],
  });
  s.uml("kitchen", 0, 0, {
    title: "Kitchen",
    stereotype: "abstract",
    icon: "factory",
    note: "makeDish() is left to each kitchen",
    props: [{ key: "dishes made", value: "0" }],
    methods: ["orderFood()", "makeDish()"],
  });
  s.uml("dish", 0, 0, {
    title: "Dish",
    stereotype: "class",
    icon: "package",
    props: [{ key: "name", value: "—" }, { key: "price", value: "—" }],
  });
  s.edge("app-kitchen", "app", "kitchen", { label: "orderFood()" });
  s.mem("kitchen", "Kitchen (some kind)", "ref");
  s.step({
    title: "The app only knows “a Kitchen”",
    narrative: "`FoodApp` calls `orderFood()` on a `Kitchen`. It never says *which* dish to cook: the method `makeDish()` is left empty for each kitchen to fill in.",
    insight: "The app stays the same no matter which kitchen ends up cooking.",
    code: "kitchen",
    active: ["app", "kitchen"],
    calls: { kitchen: "makeDish()" },
  });

  if (orders.length === 0) {
    s.step({
      title: "No orders yet",
      narrative: "Tap **Pizza**, **Burger** or **Biryani** above to place an order.",
      insight: "Each button picks a different kitchen; the app code does not change.",
      code: "pick",
      active: ["app"],
    });
    return s.steps;
  }

  let bill = 0;
  orders.forEach((kind, i) => {
    const m = MENU[kind];
    if (!s.has(kind)) {
      s.uml(kind, 0, 0, {
        title: m.kitchen,
        stereotype: "class",
        icon: "factory",
        note: "extends Kitchen",
        props: [{ key: "makes", value: m.dish }],
        methods: ["makeDish()"],
      });
      s.edge(`${kind}-inherit`, kind, "kitchen", { variant: "inherit", sh: "t", th: "b" });
      s.edge(`${kind}-dish`, kind, "dish", { label: "new Dish" });
    }
    s.prop("app", "orders", i + 1);
    s.mem("kitchen", m.kitchen, "ref");
    s.step({
      title: `Order ${i + 1}: ${m.dish}`,
      narrative: `The customer taps **${m.dish}**, so the app hands the order to a \`${m.kitchen}\` and calls the same \`orderFood()\` as always.`,
      insight: "No if/else in the app: picking the kitchen *is* the choice.",
      code: "app-call",
      active: ["app", "kitchen", kind],
      packet: { edge: "app-kitchen", label: "orderFood()" },
      calls: { app: "main()", kitchen: "orderFood()" },
    });

    bill += m.price;
    s.prop("dish", "name", m.dish, "success");
    s.prop("dish", "price", `₹${m.price}`, "success");
    s.prop("kitchen", "dishes made", i + 1);
    s.prop("app", "bill", `₹${bill}`);
    s.mem(`dish${i + 1}`, `${m.dish} ₹${m.price}`, "new");
    s.step({
      title: `${m.kitchen}.makeDish() → ${m.dish}`,
      narrative: `Inside \`orderFood()\`, the call to \`makeDish()\` lands in \`${m.kitchen}\`, which creates a ${m.dish} for ₹${m.price}.`,
      insight: "Only this kitchen knows how a " + m.dish.toLowerCase() + " is made.",
      code: kind,
      active: [kind, "dish"],
      packet: { edge: `${kind}-dish`, label: `new Dish("${m.dish}")`, tone: "success" },
      calls: { [kind]: "makeDish()" },
    });
  });

  s.step({
    title: `${orders.length} orders, app unchanged`,
    narrative: `Bill: **₹${bill}**. Every order went through the same \`orderFood()\`. A new cuisine is just one new kitchen class.`,
    insight: "New dishes are *added*, not squeezed into old code.",
    code: "pick",
    active: ["app", "kitchen", ...DISHES.filter((k) => s.has(k))],
  });
  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const orders = readList(config, "orders", DISHES);
  const s = new Scene();
  s.uml("app", 0, 0, {
    title: "FoodApp",
    stereotype: "god",
    icon: "phone",
    tone: "danger",
    note: "knows every recipe",
    props: [{ key: "if/else branches", value: "2", tone: "danger" }],
    methods: ["orderFood(type)"],
  });
  s.uml("oven", 0, 0, { title: "PizzaOven", stereotype: "class", icon: "factory", props: [{ key: "makes", value: "Pizza ₹250" }] });
  s.uml("grill", 0, 0, { title: "BurgerGrill", stereotype: "class", icon: "factory", props: [{ key: "makes", value: "Burger ₹120" }] });
  s.edge("a-oven", "app", "oven", { variant: "chaos", label: "if pizza" });
  s.edge("a-grill", "app", "grill", { variant: "chaos", label: "else if burger" });
  s.mem("app", "FoodApp (2 recipes inside)", "error");
  s.step({
    title: "One method cooks everything",
    narrative: "`orderFood(type)` is a chain of `if (type == \"pizza\") … else if (\"burger\") …`. The app itself knows how every dish is made.",
    insight: "Every new dish means opening and editing this one method.",
    code: "switch",
    active: ["app", "oven", "grill"],
  });
  const first = orders.find((k) => k !== "biryani") ?? "pizza";
  const edge = first === "pizza" ? "a-oven" : "a-grill";
  s.step({
    title: `orderFood("${first}") works`,
    narrative: `The ${first} branch matches and returns ${MENU[first].dish} for ₹${MENU[first].price}. So far, so good.`,
    insight: "It looks fine while the menu is tiny.",
    code: first,
    active: ["app", first === "pizza" ? "oven" : "grill"],
    packet: { edge, label: `"${first}"`, tone: "warning" },
  });
  s.uml("pot", 0, 0, { title: "BiryaniPot", stereotype: "class", icon: "factory", ghost: true, tone: "danger", props: [{ key: "status", value: "no branch!", tone: "danger" }] });
  s.edge("a-pot", "app", "pot", { variant: "chaos", label: "???" });
  s.step({
    title: "A customer orders biryani",
    narrative: "Biryani was just added to the menu, but nobody added a branch. The order falls through to the end of the if/else.",
    insight: "Forgetting one branch is easy when the knowledge is spread across one giant method.",
    code: "todo",
    active: ["app", "pot"],
    packet: { edge: "a-pot", label: `"biryani"`, tone: "danger" },
  });
  s.prop("app", "last result", "Order failed", "danger");
  s.mem("result", "Order failed: no kitchen for biryani", "error");
  s.step({
    title: "Order failed",
    narrative: "The customer sees **Order failed**. To fix it, someone must edit `FoodApp` again, and every other copy of this if/else.",
    insight: "With Factory Method, biryani would be one new `BiryaniKitchen` class and zero edits to the app.",
    code: "breaks",
    active: ["app", "pot"],
  });
  return s.steps;
}

export const factory: PatternDefinition = {
  id: "factory",
  name: "Factory Method",
  category: "creational",
  tagline: "Each kitchen decides which dish to make",
  intent: "Write the general steps once in a base class, and let each subclass decide which object gets created.",
  defaultConfig: { orders: ["pizza", "burger"] },
  controls: [
    { type: "append", key: "orders", label: "Pizza", icon: "package", value: "pizza", max: 4 },
    { type: "append", key: "orders", label: "Burger", icon: "package", value: "burger", max: 4 },
    { type: "append", key: "orders", label: "Biryani", icon: "package", value: "biryani", max: 4 },
    { type: "reset", key: "orders", label: "Clear", icon: "reset", to: [] },
  ],
  build,
  layout: "auto",
  preview: { nodes: [[10, 50], [40, 50], [65, 20], [65, 80], [90, 50]], edges: [[0, 1], [2, 1], [3, 1], [2, 4], [3, 4]] },
  snippets: () => import("./snippets/factory"),
  anti: {
    title: "One if/else that cooks everything",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "The steps are always the same (take order → make → serve), but *what* gets made depends on the subclass.",
      "New kinds keep arriving and you want each one as a new class, not another `else if`.",
      "Each product needs its own setup that should live in one place, like each app notification type (email, SMS, push) needing its own sender.",
    ],
    avoidWhen: [
      "There are only one or two kinds and they rarely change: a plain constructor is clearer.",
      "The kinds differ only in data (name, price): pass the data in instead of creating a class per kind.",
      "You would end up with one subclass per product just for the sake of it.",
    ],
    related: [
      { id: "abstractFactory", note: "Abstract Factory makes a whole matching *set* of things; Factory Method makes one thing." },
      { id: "templateMethod", note: "`orderFood()` is a Template Method; `makeDish()` is the creation step inside it." },
      { id: "prototype", note: "Instead of a subclass per dish, copy a ready-made sample." },
    ],
  },
  interview: {
    pitch:
      "Factory Method keeps the **steps** in a base class and lets each subclass decide **which object to make**. In the food app, `Kitchen.orderFood()` takes the order, makes the dish and serves it. The making step, `makeDish()`, is left open, and `PizzaKitchen` or `BurgerKitchen` fills it in. So a new dish is a new class, and the app code stays the same.",
    followUps: [
      {
        level: "beginner",
        q: "What problem does it solve?",
        a: "It removes the long `if (type == \"pizza\") … else if …` ladder. Without it, every new dish means editing the same method, and one forgotten branch means a failed order. With it, biryani is just one new `BiryaniKitchen` class.",
      },
      {
        level: "beginner",
        q: "How is it different from calling `new Pizza()` directly?",
        a: "With `new Pizza()`, the caller is tied to one exact class. With a factory method, the caller only knows *a kitchen gives me a dish*. You can change which dish it is without touching the caller.",
      },
      {
        level: "experienced",
        q: "Simple factory vs Factory Method: what's the difference?",
        a: "A **simple factory** is one function with a `switch` that returns the right object. It isn't one of the original 23 patterns, but it's often enough. **Factory Method** uses subclasses: each one overrides the creation step. Pick it when each kind also needs its own setup.",
      },
      {
        level: "experienced",
        q: "How does the app pick the right kitchen?",
        a: "Something still has to choose, but only **once**, at the edge of the app. A common way is a map from name to kitchen: `kitchens.get(\"pizza\")`. A new dish then adds one entry to the map, and nothing else changes.",
      },
      {
        level: "senior",
        q: "When would you remove a Factory Method from a codebase?",
        a: "When the subclasses differ only in **data**, such as a name and a price. Then one class with fields does the job. Also when there has only ever been one subclass. A layer nobody uses makes code harder to read and gives nothing back.",
      },
      {
        level: "senior",
        q: "How would you let other teams add dishes without changing your code?",
        a: "Publish the `Kitchen` type as a small, stable contract and let teams **register** their own kitchens at start-up (a plugin). Then plan for the hard parts: two plugins with the same name, a plugin that crashes, and how to change the contract without breaking everyone.",
      },
    ],
    tradeoffs: [
      "New kinds are easy to add, but each one costs a class.",
      "The caller knows less, which is good for change. It is also harder to see which class really runs.",
      "A plain constructor is clearer when there are only one or two kinds.",
    ],
  },
  refactor: [
    {
      title: "Add an abstract `Kitchen`",
      narrative: "Create a `Kitchen` with a shared `orderFood()` and an empty `makeDish()`. Nothing uses it yet.",
      insight: "Build the new path first, then move dishes onto it one by one.",
      code: "kitchen",
      add: ["kitchen", "dish"],
    },
    {
      title: "Move pizza into `PizzaKitchen`",
      narrative: "The pizza branch leaves `FoodApp` and becomes `PizzaKitchen.makeDish()`.",
      insight: "Now only one class knows how pizza is made.",
      code: "pizza",
      cut: ["oven"],
      add: ["pizza"],
      wire: ["pizza-inherit", "pizza-dish"],
    },
    {
      title: "Same move for burger",
      narrative: "The burger branch becomes `BurgerKitchen`. After the first one, it is a copy of the same shape.",
      insight: "Each move is small and the app keeps working after it.",
      code: "burger",
      cut: ["grill"],
      add: ["burger"],
      wire: ["burger-inherit", "burger-dish"],
    },
    {
      title: "Delete the if/else from the app",
      narrative: "`FoodApp` now just calls `kitchen.orderFood()`. Biryani is no longer an edit to the app: it is one new `BiryaniKitchen`.",
      insight: "The app is finished; new dishes are additions only.",
      code: "app-call",
      cut: ["pot"],
      add: ["app"],
      wire: ["app-kitchen"],
    },
  ],
};
