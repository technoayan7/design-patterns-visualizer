import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";
import type { IconName } from "../components/flow/icons";

const MODES = ["price", "ship", "both"] as const;
type VisitorId = "price" | "ship";

const ITEMS = ["book", "fruit", "phone"] as const;
type Item = (typeof ITEMS)[number];

const ITEM: Record<Item, { title: string; icon: IconName; label: string; props: Array<[string, string]> }> = {
  book: { title: "Book", icon: "layers", label: "Book", props: [["price", "₹500"]] },
  fruit: { title: "Fruit", icon: "sparkles", label: "Fruit", props: [["weight", "2 kg"], ["per kg", "₹100"]] },
  phone: { title: "Phone", icon: "phone", label: "Phone", props: [["price", "₹15,000"]] },
};

const VISITORS: Record<VisitorId, { title: string; icon: IconName; rule: Record<Item, string>; amount: Record<Item, number> }> = {
  price: {
    title: "PriceVisitor",
    icon: "wallet",
    rule: { book: "its price: ₹500", fruit: "2 kg × ₹100 = ₹200", phone: "its price: ₹15,000" },
    amount: { book: 500, fruit: 200, phone: 15000 },
  },
  ship: {
    title: "ShippingVisitor",
    icon: "truck",
    rule: { book: "flat ₹40", fruit: "2 kg × ₹30 = ₹60", phone: "insured: ₹100" },
    amount: { book: 40, fruit: 60, phone: 100 },
  },
};

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function build(config: PatternConfig): SimStep[] {
  const mode = readString(config, "visitor", MODES, "both");
  const runs: VisitorId[] = mode === "both" ? ["price", "ship"] : [mode];
  const s = new Scene();

  s.uml("cart", 0, 0, {
    title: "Cart",
    stereotype: "client",
    icon: "cart",
    props: [{ key: "items", value: "3" }],
    methods: ["total(visitor)"],
  });
  for (const it of ITEMS) {
    s.uml(it, 0, 0, {
      title: ITEM[it].title,
      stereotype: "class",
      icon: ITEM[it].icon,
      props: ITEM[it].props.map(([key, value]) => ({ key, value })),
      methods: ["accept(v)"],
    });
    s.edge(`cart-${it}`, "cart", it, { variant: "compose" });
  }
  for (const v of ["price", "ship"] as const) {
    s.uml(v, 0, 0, {
      title: VISITORS[v].title,
      stereotype: "class",
      icon: VISITORS[v].icon,
      note: "implements Visitor",
      props: [{ key: "sum", value: "₹0" }],
      methods: ["visitBook()", "visitFruit()", "visitPhone()"],
    });
    for (const it of ITEMS) s.edge(`${it}-${v}`, it, v, { label: `visit${ITEM[it].title}` });
  }

  s.mem("cart", "[Book, Fruit, Phone]", "new");
  s.step({
    title: "A cart with three kinds of item",
    narrative: "The cart holds a **Book** (₹500), **Fruit** (2 kg at ₹100/kg) and a **Phone** (₹15,000). Each kind is priced and shipped differently.",
    insight: "Different item types need different rules, but we don't want those rules inside the item classes.",
    code: "cart",
    active: ["cart", "book", "fruit", "phone"],
  });

  s.step({
    title: "Every item can accept a visitor",
    narrative: "Each item has one tiny method, `accept(v)`, which just calls `v.visitBook(this)`, `v.visitFruit(this)`, and so on.",
    insight: "This one method is the only thing items ever need; new calculations never touch them again.",
    code: "accept",
    active: ["book", "fruit", "phone"],
    packet: { edge: "cart-book", label: "accept(v)" },
    calls: { book: "accept(v)" },
  });

  runs.forEach((v, runIndex) => {
    const spec = VISITORS[v];
    let sum = 0;
    s.edge(`cart-${v}`, "cart", v, { label: "total()" });
    for (const it of ITEMS) {
      sum += spec.amount[it];
      s.prop(v, "sum", rupees(sum), "success");
      s.mem(`${v} sum`, rupees(sum), "new");
      s.step({
        title: `${spec.title} visits the ${ITEM[it].title}`,
        narrative: `\`${it}.accept(${v === "price" ? "price" : "shipping"})\` calls \`visit${ITEM[it].title}()\`. The rule for a ${it}: **${spec.rule[it]}**.`,
        insight:
          it === "fruit"
            ? "The visitor knows it got a Fruit, so it can use weight. No type checks needed."
            : runIndex === 1 && it === "book"
              ? "A whole new calculation, and Book, Fruit and Phone were not edited at all."
              : "Each item routes the visitor to the right method by itself.",
        code: `${v}-${it}`,
        active: [it, v],
        packet: { edge: `${it}-${v}`, label: `visit${ITEM[it].title}()`, tone: "success" },
        calls: { [it]: "accept(v)", [v]: `visit${ITEM[it].title}()` },
      });
    }
    s.prop("cart", v === "price" ? "price" : "shipping", rupees(sum), "success");
    s.step({
      title: `${v === "price" ? "Price" : "Shipping"} total: ${rupees(sum)}`,
      narrative: `The cart loops over its items with the same \`total(cart, visitor)\` method and gets **${rupees(sum)}**.`,
      insight: "The loop is the same for every visitor; only the visitor object changes.",
      code: `${v}-total`,
      active: ["cart", v],
      packet: { edge: `cart-${v}`, label: rupees(sum), tone: "success", reverse: true },
      calls: { cart: "total(visitor)" },
    });
  });

  if (mode !== "both") {
    const other: VisitorId = mode === "price" ? "ship" : "price";
    s.edge(`cart-${other}`, "cart", other, { label: "total()" });
    s.step({
      title: `Next: ${VISITORS[other].title}`,
      narrative: `Need ${other === "ship" ? "shipping" : "prices"} too? Pass a \`${VISITORS[other].title}\` to the same loop. Pick **Both** to watch it run.`,
      insight: "A new operation is one new visitor class; the item classes stay closed.",
      code: `${other}-total`,
      active: ["cart", other],
    });
  }

  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const mode = readString(config, "visitor", MODES, "both");
  const s = new Scene();
  s.uml("cart", 0, 0, { title: "Cart", stereotype: "client", icon: "cart", props: [{ key: "items", value: "3" }] });
  for (const it of ITEMS) {
    s.uml(it, 0, 0, {
      title: ITEM[it].title,
      stereotype: "class",
      icon: ITEM[it].icon,
      props: ITEM[it].props.map(([key, value]) => ({ key, value })),
    });
    s.edge(`cart-${it}`, "cart", it, { variant: "compose" });
  }
  s.uml("price", 0, 0, {
    title: "PriceCalculator",
    stereotype: "god",
    icon: "wallet",
    tone: "danger",
    props: [{ key: "type checks", value: "3", tone: "danger" }],
    methods: ["price(cart)"],
  });
  s.uml("ship", 0, 0, {
    title: "ShippingCalculator",
    stereotype: "god",
    icon: "truck",
    tone: "danger",
    props: [{ key: "type checks", value: "2 (1 missing)", tone: "danger" }],
    methods: ["shipping(cart)"],
  });
  for (const it of ITEMS) {
    s.edge(`pc-${it}`, "price", it, { variant: "chaos", label: "instanceof?" });
    if (it !== "phone") s.edge(`sc-${it}`, "ship", it, { variant: "chaos", label: "instanceof?" });
  }

  s.step({
    title: "The same cart",
    narrative: "Book ₹500, Fruit 2 kg at ₹100/kg, Phone ₹15,000. The items are plain data with no `accept()`.",
    insight: "Without help from the items, every calculator must work out what each item is.",
    code: "cart",
    active: ["cart"],
  });
  s.prop("cart", "price", "₹15,700");
  s.step({
    title: "PriceCalculator checks every type",
    narrative: "`if (item instanceof Book) … else if (item instanceof Fruit) … else if (item instanceof Phone)`. It works: **₹15,700**.",
    insight: "Type checks spread knowledge of every item class into the calculator.",
    code: "price-check",
    active: ["price", "book", "fruit", "phone"],
    packet: { edge: "pc-fruit", label: "is it Fruit?", tone: "danger" },
  });
  s.step({
    title: "ShippingCalculator copies the checks",
    narrative: "A second calculator repeats the same `instanceof` ladder with different numbers.",
    insight: "Two ladders over the same types must be kept in sync by hand.",
    code: "ship-check",
    active: ["ship", "book", "fruit"],
    packet: { edge: "sc-book", label: "is it Book?", tone: "danger" },
  });
  s.prop("ship", "type checks", "Phone forgotten", "danger");
  s.step({
    title: "Phone was forgotten",
    narrative: "Nobody added a Phone branch to the shipping ladder. No compiler error, no warning.",
    insight: "The compiler can't tell you a type check is missing.",
    code: "forgot",
    active: ["ship", "phone"],
  });
  s.prop("cart", "shipping", "₹100 (should be ₹200)", "danger");
  s.mem("shipping", "₹100 — phone shipped free!", "error");
  s.step({
    title: "The phone ships for free",
    narrative: `Shipping comes out as **₹100** instead of ₹200. ${mode === "price" ? "Prices look fine, so" : "The"} bug quietly costs the shop money on every phone.`,
    insight: "With a Visitor interface, forgetting `visitPhone()` would not even compile.",
    code: "ship",
    active: ["cart", "ship", "phone"],
  });
  return s.steps;
}

export const visitor: PatternDefinition = {
  id: "visitor",
  name: "Visitor",
  category: "behavioral",
  tagline: "Price and ship a cart without touching the item classes",
  intent: "Keep each calculation (pricing, shipping) in its own visitor class with one method per item type. Items just say `accept(visitor)`, so you can add new calculations without editing the items.",
  defaultConfig: { visitor: "both" },
  controls: [
    {
      type: "select",
      key: "visitor",
      label: "Run visitor",
      options: [
        { value: "price", label: "Price", icon: "wallet" },
        { value: "ship", label: "Shipping", icon: "truck" },
        { value: "both", label: "Both", icon: "layers" },
      ],
    },
  ],
  build,
  preview: { nodes: [[8, 30], [38, 12], [38, 30], [38, 48], [72, 18], [72, 42]], edges: [[0, 1], [0, 2], [0, 3], [1, 4], [2, 4], [3, 5]] },
  layout: "auto",
  snippets: () => import("./snippets/visitor"),
  anti: {
    title: "Type checks in every calculator",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "You have a fixed set of item types (book, fruit, phone) but keep adding new calculations over them (price, shipping, tax).",
      "`instanceof` / type checks for the same types are spread across several places.",
      "You want the compiler to tell you when a new calculation forgets a type.",
    ],
    avoidWhen: [
      "New item types are added often: every visitor must then get a new method.",
      "There is only one calculation: a normal method on each item is simpler.",
      "Your language has exhaustive `match` on a closed set of types (like Rust enums): that already does the job.",
    ],
    related: [
      { id: "composite", note: "Visitors often walk a Composite tree, like a cart that contains boxes of items." },
      { id: "iterator", note: "An Iterator walks the items; the Visitor decides what to do with each one." },
      { id: "strategy", note: "Strategy swaps one algorithm; a Visitor holds one algorithm per item type." },
    ],
  },
  interview: {
    pitch:
      "Visitor lets you add **new calculations without changing the items**. The cart has a book, fruit and a phone. Each has one small method, `accept(visitor)`. The price rules live in a `PriceVisitor`, and the shipping rules live in a `ShippingVisitor`, with one method per item type. Tax would be one more visitor, and the items stay the same.",
    followUps: [
      {
        level: "beginner",
        q: "What does `accept()` do?",
        a: "It tells the visitor what kind of item this is. A book calls `v.visitBook(this)`, and a phone calls `v.visitPhone(this)`. So the right rule runs, and nobody checks types with `instanceof`.",
      },
      {
        level: "beginner",
        q: "How does this prevent the missing phone bug?",
        a: "The `Visitor` type says there **must** be a `visitPhone()` method. If the shipping visitor doesn't have it, the code doesn't compile. An `if` ladder just skips the phone and charges too little.",
      },
      {
        level: "experienced",
        q: "What is easy to add, and what is hard?",
        a: "A new **calculation** is easy: one new visitor. A new **item type** is hard: every visitor needs a new method. So use it when the types rarely change and the calculations often do.",
      },
      {
        level: "experienced",
        q: "What is double dispatch?",
        a: "The code that runs depends on **two** things: the item type and the visitor type. Most languages pick a method by only one object. Visitor makes two calls to get there: first `item.accept(v)`, then `v.visitBook(item)`.",
      },
      {
        level: "senior",
        q: "Is Visitor still needed in modern languages?",
        a: "Often not. Java has **sealed** types with `switch`, and Rust has enums with `match`. The compiler tells you when you miss a type, and there's no `accept()` to write. Visitor is still useful in older versions, or when it walks a deep tree and keeps running totals.",
      },
      {
        level: "senior",
        q: "Your visitor is part of a public library. How do you add a new item type?",
        a: "Adding `visitGame()` to the interface breaks everyone who wrote a visitor. Give it a **default** that calls a general `visitOther(item)`, so old visitors still compile. But a default can hide a missing rule, so log when it's used. If types will change often, Visitor is the wrong choice for a public API.",
      },
    ],
    tradeoffs: [
      "New calculations are easy, but new item types are expensive.",
      "The rules for one calculation sit together, but an item's behaviour is spread over many visitors.",
      "Visitors need to read the items' data, so items may have to show more than you'd like.",
    ],
  },
  refactor: [
    {
      title: "Give every item an `accept()`",
      narrative: "Book, Fruit and Phone each get one line: `accept(v)` calls `v.visitBook(this)` and so on.",
      insight: "This small change is the last edit the item classes will need.",
      code: "accept",
      add: ["book", "fruit", "phone"],
    },
    {
      title: "PriceCalculator becomes `PriceVisitor`",
      narrative: "Each `instanceof` branch turns into its own method: `visitBook`, `visitFruit`, `visitPhone`.",
      insight: "The ladder is gone; the item itself picks the right method.",
      code: "price-book",
      cut: ["pc-book", "pc-fruit", "pc-phone"],
      add: ["price"],
      wire: ["book-price", "fruit-price", "phone-price"],
    },
    {
      title: "ShippingCalculator becomes `ShippingVisitor`",
      narrative: "Same move for shipping. Because the `Visitor` interface demands `visitPhone()`, the missing phone rule must now be written.",
      insight: "The bug from before becomes a compile error.",
      code: "ship-phone",
      cut: ["sc-book", "sc-fruit"],
      add: ["ship"],
      wire: ["book-ship", "fruit-ship", "phone-ship"],
    },
    {
      title: "The cart runs any visitor",
      narrative: "One loop, `total(cart, visitor)`, works for price, shipping, and whatever comes next (like tax).",
      insight: "New calculations plug into the same loop without touching the items.",
      code: "loop",
      add: ["cart"],
      wire: ["cart-price", "cart-ship"],
    },
  ],
};
