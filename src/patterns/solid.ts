import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const PRICE = 200;

function build(config: PatternConfig): SimStep[] {
  const student = readBool(config, "student");
  const gift = readBool(config, "gift");
  const fake = readBool(config, "fake");
  const offer = student
    ? { id: "student", title: "StudentOff", percent: 10, tag: "student" }
    : { id: "happy", title: "HappyHour", percent: 20, tag: "happy" };
  const total = (PRICE * (100 - offer.percent)) / 100;
  const payer = gift ? { id: "gift", title: "GiftCard", tag: "gift", done: "used" } : { id: "card", title: "Card", tag: "card", done: "charged" };
  const s = new Scene();

  s.uml("till", 0, 0, {
    title: "Main",
    stereotype: "client",
    icon: "cart",
    note: "The café till",
    props: [{ key: "order", value: `2 coffees · ₹${PRICE}` }],
  });
  s.uml("checkout", 0, 0, {
    title: "Checkout",
    stereotype: "class",
    icon: "workflow",
    props: [{ key: "job", value: "run the sale" }],
    methods: ["sell(price)"],
  });
  s.uml("receipt", 0, 0, {
    title: "Receipt",
    stereotype: "class",
    icon: "code",
    props: [{ key: "job", value: "print what was paid" }],
    methods: ["print(amount)"],
  });
  s.edge("till-checkout", "till", "checkout");
  s.edge("checkout-receipt", "checkout", "receipt", { variant: "compose" });
  s.mem("S", "Single responsibility", "ref");
  s.step({
    title: "S: one class, one job",
    narrative: "This is the till in a café. `Checkout` runs the sale. `Receipt` prints the slip. Each class has **one job**, so each has one reason to change.",
    insight: "A new receipt design now touches `Receipt` only. Nobody has to open the code that takes money.",
    code: "single",
    active: ["checkout", "receipt"],
  });

  s.uml("discount", 0, 0, { title: "Discount", stereotype: "interface", icon: "network", methods: ["apply(price)"] });
  s.uml("happy", 0, 0, {
    title: "HappyHour",
    stereotype: "class",
    icon: "timer",
    props: [{ key: "takes off", value: "20%" }],
    methods: ["apply(price)"],
  });
  s.edge("checkout-discount", "checkout", "discount", { variant: "compose", label: "uses" });
  s.edge("happy-discount", "happy", "discount", { variant: "inherit" });
  s.mem("O", "Open to add, closed to edit", "ref");
  s.step({
    title: "O: add new code, don't edit old code",
    narrative: "Every offer is its own small class with one method, `apply(price)`. `Checkout` only knows the `Discount` interface.",
    insight: "A new offer is a **new class**. The code that already works stays closed, so you can't break it.",
    code: "open",
    active: ["checkout", "discount", "happy"],
  });

  if (student) {
    s.uml("student", 0, 0, {
      title: "StudentOff",
      stereotype: "class",
      icon: "users",
      tone: "success",
      props: [{ key: "takes off", value: "10%", tone: "success" }],
      methods: ["apply(price)"],
    });
    s.edge("student-discount", "student", "discount", { variant: "inherit" });
    s.step({
      title: "Add a student offer",
      narrative: "The café wants 10% off for students. We write one new class, `StudentOff`. Not one line of `Checkout` or `HappyHour` changes.",
      insight: "This is the test for O: can you add the next feature without opening the old files?",
      code: "student",
      active: ["student", "discount"],
    });
  }

  s.uml("payment", 0, 0, { title: "Payment", stereotype: "interface", icon: "network", methods: ["pay(amount)"] });
  s.uml("card", 0, 0, { title: "Card", stereotype: "class", icon: "card", methods: ["pay(amount)", "refund(amount)"] });
  s.uml("gift", 0, 0, { title: "GiftCard", stereotype: "class", icon: "wallet", methods: ["pay(amount)"] });
  s.edge("checkout-payment", "checkout", "payment", { variant: "compose", label: "uses" });
  s.edge("card-payment", "card", "payment", { variant: "inherit" });
  s.edge("gift-payment", "gift", "payment", { variant: "inherit" });
  s.mem("L", "Liskov substitution", "ref");
  s.step({
    title: "L: every version must keep the promise",
    narrative: "`Payment` promises one thing: `pay(amount)` takes the money. `Card` and `GiftCard` both do exactly that, so `Checkout` can use **either one**.",
    insight: "If one version throws \"not supported\", the promise is broken, and callers start checking types with `if`.",
    code: "sub",
    active: ["payment", "card", "gift"],
  });

  s.uml("refunds", 0, 0, { title: "Refunds", stereotype: "interface", icon: "network", methods: ["refund(amount)"] });
  s.edge("card-refunds", "card", "refunds", { variant: "inherit" });
  s.mem("I", "Interface segregation", "ref");
  s.step({
    title: "I: keep interfaces small",
    narrative: "A gift card can't give money back. So `refund()` gets its **own** small interface. `Card` signs up for both. `GiftCard` signs up only for `Payment`.",
    insight: "No class is forced to have a method it can't really do.",
    code: "small",
    active: ["refunds", "card", "gift"],
  });

  s.prop("checkout", "gets", "a Discount and a Payment", "accent");
  s.mem("D", "Dependency inversion", "ref");
  s.step({
    title: "D: depend on the interface",
    narrative: `\`Checkout\` never says \`new Card()\`. \`Main\` creates the parts, then hands them in: \`new Checkout(new ${offer.title}(), new ${payer.title}())\`.`,
    insight: "The important code (the sale) doesn't depend on the details (which card company). Both depend on a small interface.",
    code: "inject",
    active: ["till", "checkout"],
    packet: { edge: "till-checkout", label: `${offer.title} + ${payer.title}`, tone: "success" },
  });

  if (fake) {
    s.uml("fake", 0, 0, {
      title: "FakePayment",
      stereotype: "class",
      icon: "shield",
      tone: "success",
      props: [{ key: "paid", value: "[ ]" }],
      methods: ["pay(amount)"],
    });
    s.edge("fake-payment", "fake", "payment", { variant: "inherit" });
    s.prop("fake", "paid", `[${total}]`, "success");
    s.mem("test result", "✓ passed, no card charged", "new");
    s.step({
      title: "In a test, hand in a fake",
      narrative: `The test gives \`Checkout\` a \`FakePayment\` that only writes down the amount. We check the list: **[${total}]**. No real card was charged.`,
      insight: "Because `Checkout` never creates its own payment, a test can swap it in one line.",
      code: "fake",
      active: ["payment", "fake"],
      packet: { edge: "fake-payment", label: `pay(${total})`, tone: "success", reverse: true },
      calls: { fake: "pay(amount)" },
    });
  }

  s.mem("price", `₹${PRICE}`);
  s.step({
    title: "Now sell two coffees",
    narrative: `The till calls \`sell(${PRICE})\`. \`Checkout\` asks its discount first. It doesn't know which offer it holds.`,
    insight: "`sell()` is three short lines: apply the offer, take the money, print the slip.",
    code: "apply",
    active: ["till", "checkout", "discount"],
    packet: { edge: "till-checkout", label: `sell(${PRICE})` },
    traffic: [{ edge: "checkout-discount", label: `apply(${PRICE})`, delay: 0.6 }],
    calls: { checkout: "sell(price)", discount: "apply(price)" },
  });

  s.prop(offer.id, "answer", `₹${total}`, "success");
  s.mem("total", `₹${total}`, "new");
  s.step({
    title: `${offer.title} takes ${offer.percent}% off`,
    narrative: `\`${offer.title}\` turns ₹${PRICE} into **₹${total}** and gives the number back.`,
    insight: "The maths for one offer sits in one tiny class, so it takes one tiny test.",
    code: offer.tag,
    active: [offer.id, "discount"],
    packet: { edge: `${offer.id}-discount`, label: `₹${total}`, tone: "success" },
    calls: { [offer.id]: "apply(price)" },
  });

  s.prop(payer.id, payer.done, `₹${total}`, "success");
  s.step({
    title: `The ${gift ? "gift card" : "card"} pays`,
    narrative: `\`Checkout\` calls \`payment.pay(${total})\`. The object behind the interface is a \`${payer.title}\`, so ${gift ? "the gift card is used" : "the card is charged"}.`,
    insight: "Same line of code for every way to pay.",
    code: payer.tag,
    active: ["checkout", "payment", payer.id],
    packet: { edge: "checkout-payment", label: `pay(${total})` },
    traffic: [{ edge: `${payer.id}-payment`, label: `pay(${total})`, reverse: true, delay: 0.6 }],
    calls: { payment: "pay(amount)", [payer.id]: "pay(amount)" },
  });

  s.prop("receipt", "printed", `₹${total}`, "success");
  s.step({
    title: "Print it, and the sale is done",
    narrative: `\`Receipt\` prints **₹${total}**. Offer, payment and receipt can each change without touching the others.`,
    insight: "SOLID in one line: when something changes, only one small class should have to change with it.",
    code: "print",
    active: ["checkout", "receipt"],
    packet: { edge: "checkout-receipt", label: `print(${total})`, tone: "success" },
    calls: { receipt: "print(amount)" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("till", 0, 0, {
    title: "Main",
    stereotype: "client",
    icon: "cart",
    note: "The café till",
    props: [{ key: "order", value: `2 coffees · ₹${PRICE}` }],
  });
  s.uml("checkout", 0, 0, {
    title: "Checkout",
    stereotype: "god",
    icon: "workflow",
    tone: "danger",
    props: [{ key: "jobs", value: "offers, card, receipt", tone: "danger" }],
    methods: ["sell(price, offer)"],
  });
  s.uml("card", 0, 0, { title: "Card", stereotype: "class", icon: "card", methods: ["pay(amount)", "refund(amount)"] });
  s.edge("till-checkout-x", "till", "checkout", { variant: "chaos" });
  s.edge("checkout-card-x", "checkout", "card", { variant: "chaos", label: "new Card()" });
  s.mem("Checkout", "does everything", "error");
  s.step({
    title: "One class does every job",
    narrative: "`Checkout` works out offers, charges the card **and** prints the receipt.",
    insight: "Breaks **S**. Three teams now edit the same file, for three different reasons.",
    code: "jobs",
    active: ["checkout"],
  });

  s.prop("checkout", "if / else", "happy, student, …", "danger");
  s.step({
    title: "Every new offer is another else if",
    narrative: "A student offer means opening `sell()` and adding a branch. Then you test every old offer again.",
    insight: "Breaks **O**. Working code is edited each time, so it can break each time.",
    code: "ifs",
    active: ["till", "checkout"],
    packet: { edge: "till-checkout-x", label: "sell(200, \"student\")", tone: "danger" },
    calls: { checkout: "sell(price, offer)" },
  });

  s.uml("fat", 0, 0, { title: "Payment", stereotype: "interface", icon: "network", tone: "danger", note: "Too big", methods: ["pay(amount)", "refund(amount)"] });
  s.uml("gift", 0, 0, {
    title: "GiftCard",
    stereotype: "class",
    icon: "wallet",
    tone: "danger",
    props: [{ key: "refund()", value: "throws!", tone: "danger" }],
    methods: ["pay(amount)", "refund(amount)"],
  });
  s.edge("card-fat", "card", "fat", { variant: "inherit" });
  s.edge("gift-fat", "gift", "fat", { variant: "inherit" });
  s.step({
    title: "One big interface for everything",
    narrative: "`Payment` asks for `pay()` **and** `refund()`. A gift card can't refund, but it must have the method. So it throws an error.",
    insight: "Breaks **I**. The class has to promise something it can't do.",
    code: "breaks",
    active: ["fat", "gift"],
  });

  s.mem("refund", "gift cards can't refund", "error");
  s.step({
    title: "The refund page crashes",
    narrative: "The refund code goes through a list of payments and calls `refund()` on each. The gift card **blows up** halfway.",
    insight: "Breaks **L**. The caller trusted the interface, and one version didn't keep the promise.",
    code: "crash",
    active: ["fat", "gift"],
    packet: { edge: "gift-fat", label: "error!", tone: "danger" },
    calls: { gift: "refund(amount)" },
  });

  s.prop("card", "charged", "₹160 in a test!", "danger");
  s.mem("unit test", "charged a real card", "error");
  s.step({
    title: "The test charges a real card",
    narrative: "`Checkout` creates its own `Card` inside. A test can't swap it, so running the tests takes **real money**.",
    insight: "Breaks **D**. The important code is glued to one exact card class.",
    code: "real",
    active: ["checkout", "card"],
    packet: { edge: "checkout-card-x", label: "pay(160)", tone: "danger" },
    calls: { card: "pay(amount)" },
  });
  return s.steps;
}

export const solid: PatternDefinition = {
  id: "solid",
  name: "SOLID Principles",
  category: "principles",
  tagline: "Five rules that keep code easy to change",
  intent: "Five short rules for classes: one job each, add instead of edit, keep promises, keep interfaces small, and depend on interfaces. Together they mean a change in one place doesn't break another.",
  controls: [
    { type: "toggle", key: "student", label: "Add a student offer", icon: "users" },
    { type: "toggle", key: "gift", label: "Pay by gift card", icon: "wallet" },
    { type: "toggle", key: "fake", label: "Test with a fake", icon: "shield" },
  ],
  defaultConfig: { student: false, gift: false, fake: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 50], [36, 50], [64, 14], [64, 50], [64, 86], [90, 14], [90, 50]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [5, 2], [6, 3]],
  },
  snippets: () => import("./snippets/solid"),
  anti: { title: "One class that does everything", build: buildAnti },
  guide: {
    useWhen: [
      "A small change keeps breaking things that have nothing to do with it.",
      "The same class is edited by many people, for many different reasons.",
      "Code is hard to test because it creates its own database, card or email client.",
    ],
    avoidWhen: [
      "The script is short and will be thrown away. One file is fine.",
      "There is only one version and no second one in sight: an interface for it is just an extra file.",
      "You'd split a class only to make it smaller. Split by *reason to change*, not by number of lines.",
    ],
    related: [
      { id: "strategy", note: "Strategy is **O** and **D** in action: each way of doing a job is a class behind one interface." },
      { id: "decorator", note: "Decorator adds behaviour by wrapping an object, so the old class stays closed." },
      { id: "adapter", note: "Adapter lets your code depend on *your* interface, not on someone else's class." },
      { id: "factory", note: "A factory is a good place to create the real parts and hand them in." },
    ],
  },
  interview: {
    pitch:
      "SOLID is five rules that keep code easy to change. **S**: a class has one job. **O**: add a feature with new code, not by editing old code. **L**: every version of an interface must keep its promise. **I**: keep interfaces small. **D**: depend on an interface and get the real thing from outside. In a café till, `Checkout` gets a `Discount` and a `Payment`, so a new offer is one new class.",
    followUps: [
      {
        level: "beginner",
        q: "What does \"one job\" really mean?",
        a: "One **reason to change**. If the design team and the payments team both edit the same class, it has two jobs. The number of lines or methods doesn't matter much.",
      },
      {
        level: "beginner",
        q: "How do you add a feature without editing old code?",
        a: "Put an interface at the place that keeps changing. `Checkout` knows only `Discount`. A new offer is a new class that has `apply(price)`. You still edit one line where the parts are put together.",
      },
      {
        level: "experienced",
        q: "Give a real example of breaking Liskov.",
        a: "A read-only list that has an `add()` method which throws an error. Or a `Square` that extends `Rectangle`: setting the width also changes the height, so code that works for rectangles gets a wrong area. The code compiles, but the promise is broken.",
      },
      {
        level: "experienced",
        q: "Dependency inversion vs dependency injection?",
        a: "**Inversion** is the rule: important code depends on an interface, not on details. **Injection** is one way to do it: pass the object in through the constructor. You don't need a framework for that. A plain constructor is enough.",
      },
      {
        level: "experienced",
        q: "Aren't Liskov and interface segregation the same thing?",
        a: "They often show up together. A big interface forces a class to have methods it can't do (**I**), so the class throws errors (**L**). Splitting the interface usually fixes both.",
      },
      {
        level: "senior",
        q: "When does SOLID make code worse?",
        a: "When you add interfaces for changes that never come. Reading one simple flow then means opening ten files. I wait until there is a **second real case**, or a test that needs a swap, and only then add the interface.",
      },
      {
        level: "senior",
        q: "How do you bring SOLID into a big old codebase?",
        a: "Not all at once. Look at the history to find the files that **change most and break most**. Write tests around the current behaviour first. Then pull out one job at a time, each in a small change that can go live alone.",
      },
      {
        level: "senior",
        q: "Do these rules matter outside classes?",
        a: "Yes. A service should have one clear job too. A new version of an API must keep its old promises, which is Liskov between teams. And a small API is easier to keep stable than one that does everything.",
      },
    ],
    tradeoffs: [
      "Changes stay small and safe, but there are more files to find your way through.",
      "Interfaces make tests easy, but each one is an extra step when you read the code.",
      "Splitting early costs time; splitting late costs a bigger clean-up. Wait for the second real case.",
    ],
  },
  refactor: [
    {
      title: "S: move the receipt out",
      narrative: "Printing the slip leaves `Checkout` and becomes a small `Receipt` class.",
      insight: "Start with the easiest job to pull out. Each move makes the next one simpler.",
      code: "single",
      add: ["receipt"],
      wire: ["checkout-receipt"],
    },
    {
      title: "O: give each offer its own class",
      narrative: "The `if / else` ladder becomes a `Discount` interface. The happy-hour branch becomes `HappyHour`.",
      insight: "The next offer is a new file, not a new branch.",
      code: "open",
      add: ["checkout", "discount", "happy"],
      wire: ["checkout-discount", "happy-discount"],
    },
    {
      title: "I and L: split the big interface",
      narrative: "`Payment` keeps only `pay()`. `refund()` moves to `Refunds`, and only `Card` signs up for it. `GiftCard` no longer has to throw.",
      insight: "Every class now does everything it promises.",
      code: "small",
      cut: ["fat"],
      add: ["payment", "refunds", "card", "gift"],
      wire: ["card-payment", "gift-payment", "card-refunds"],
    },
    {
      title: "D: hand the payment in",
      narrative: "`Checkout` stops calling `new Card()`. It holds a `Payment` that it gets from outside.",
      insight: "A test can now pass a fake, and no real card is charged.",
      code: "inject",
      cut: ["checkout-card-x", "till-checkout-x"],
      add: ["till"],
      wire: ["checkout-payment", "till-checkout"],
    },
  ],
};
