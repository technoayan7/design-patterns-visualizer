import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function build(config: PatternConfig): SimStep[] {
  const cheese = readBool(config, "cheese", true);
  const toasted = readBool(config, "toasted", false);
  const s = new Scene();
  const fillings: string[] = [];
  let price = 60;

  s.uml("customer", 0, 0, {
    title: "Customer",
    stereotype: "client",
    icon: "cart",
    props: [{ key: "wants", value: `paneer${cheese ? " + cheese" : ""}${toasted ? ", toasted" : ""}` }],
    methods: ["main()"],
  });
  s.uml("builder", 0, 0, {
    title: "SandwichBuilder",
    stereotype: "class",
    icon: "layers",
    note: "every method returns this",
    props: [
      { key: "bread", value: "brown" },
      { key: "fillings", value: "[]" },
      { key: "toasted", value: "no" },
      { key: "price", value: "₹60" },
    ],
    methods: ["filling()", "sauce()", "cheese()", "toast()", "build()"],
  });
  s.uml("sandwich", 0, 0, {
    title: "Sandwich",
    stereotype: "class",
    icon: "package",
    note: "finished, never changes",
    props: [{ key: "status", value: "not made yet" }],
    ghost: true,
  });
  s.edge("customer-builder", "customer", "builder", { label: "chain calls" });
  s.mem("builder", "SandwichBuilder(brown)", "new");
  s.step({
    title: "Start with the bread",
    narrative: "At the counter you start with `new SandwichBuilder(\"brown bread\")`. Bread is the one thing every sandwich must have.",
    insight: "Required choices go in the constructor; everything else is optional.",
    code: "start",
    active: ["customer", "builder"],
    packet: { edge: "customer-builder", label: `new SandwichBuilder("brown")` },
  });

  const add = (method: string, label: string, cost: number, code: string, narrative: string, insight: string) => {
    fillings.push(label);
    price += cost;
    s.prop("builder", "fillings", `[${fillings.join(", ")}]`, "success");
    s.prop("builder", "price", `₹${price}`);
    s.mem("builder", `${fillings.length} item(s), ₹${price}`, "value");
    s.step({
      title: `.${method}`,
      narrative,
      insight,
      code,
      active: ["customer", "builder"],
      packet: { edge: "customer-builder", label: `.${method}` },
      calls: { builder: method.replace(/\(.*\)/, "()") },
    });
  };

  add("filling(\"paneer\")", "paneer", 40, "filling", "Add paneer. The builder writes it down and adds ₹40 to the price.", "Each call says exactly what it means: no guessing what argument 3 is.");
  add("sauce(\"mint\")", "mint sauce", 0, "sauce", "Add mint sauce, free of charge.", "Calls read like the order you would say out loud.");
  if (cheese) {
    add("cheese()", "cheese", 20, "cheese", "You want cheese, so you call `.cheese()`. Plus ₹20.", "Optional extras are just calls you make, or skip.");
  }
  if (toasted) {
    s.prop("builder", "toasted", "yes", "success");
    price += 10;
    s.prop("builder", "price", `₹${price}`);
    s.step({
      title: ".toast()",
      narrative: "You want it toasted, so you call `.toast()`. Plus ₹10.",
      insight: "Turn an extra on by calling it; there is no `true`/`false` to mix up.",
      code: "toast",
      active: ["customer", "builder"],
      packet: { edge: "customer-builder", label: ".toast()" },
      calls: { builder: "toast()" },
    });
  }
  if (!cheese && !toasted) {
    s.step({
      title: "No extras: just skip them",
      narrative: "No cheese, not toasted. You simply don't call `.cheese()` or `.toast()`.",
      insight: "Skipping an option costs nothing: no `false, false` at the end of a long call.",
      code: "chain",
      active: ["customer", "builder"],
    });
  }

  s.edge("builder-sandwich", "builder", "sandwich", { label: "build()" });
  s.patch("sandwich", { ghost: false });
  s.prop("sandwich", "status", "ready", "success");
  s.prop("sandwich", "contents", `brown + ${fillings.join(", ")}`);
  s.prop("sandwich", "toasted", toasted ? "yes" : "no");
  s.prop("sandwich", "price", `₹${price}`, "success");
  s.mem("lunch", `Sandwich ₹${price}`, "new");
  s.step({
    title: ".build()",
    narrative: `\`.build()\` hands everything over and a finished **Sandwich** comes out, ₹${price}.`,
    insight: "The sandwich is only created once all choices are made, so it is never half-made.",
    code: "build",
    active: ["builder", "sandwich"],
    packet: { edge: "builder-sandwich", label: "new Sandwich(…)", tone: "success" },
    calls: { builder: "build()" },
  });

  s.step({
    title: "Enjoy, and it won't change",
    narrative: `The customer prints the order: brown bread with ${fillings.join(", ")}${toasted ? ", toasted" : ""}, ₹${price}. Try the **Cheese** and **Toasted** toggles.`,
    insight: "Same builder, any combination, and the code stays readable.",
    code: "print",
    active: ["customer", "sandwich"],
    calls: { customer: "main()" },
  });
  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const cheese = readBool(config, "cheese", true);
  const toasted = readBool(config, "toasted", false);
  const swapped = cheese !== toasted;
  const s = new Scene();
  s.uml("customer", 0, 0, {
    title: "Customer",
    stereotype: "client",
    icon: "cart",
    props: [{ key: "wants", value: `cheese: ${cheese ? "yes" : "no"}, toasted: ${toasted ? "yes" : "no"}` }],
  });
  s.uml("sandwich", 0, 0, {
    title: "Sandwich",
    stereotype: "god",
    icon: "package",
    tone: "danger",
    note: "5 positional parameters",
    methods: ["Sandwich(bread, filling, sauce, bool, bool)"],
  });
  s.edge("c-s", "customer", "sandwich", { variant: "chaos", label: "new Sandwich(…5 args)" });
  s.step({
    title: "One constructor with five parameters",
    narrative: "`Sandwich(bread, filling, sauce, cheese, toasted)`. Two of them are plain `true`/`false`.",
    insight: "At the call site you just see `true, false`, with no names attached.",
    code: "ctor",
    active: ["sandwich"],
  });
  s.step({
    title: "Which boolean was which?",
    narrative: `The customer writes \`new Sandwich("brown", "paneer", "mint", ${toasted}, ${cheese})\`, putting the two booleans in the wrong order.`,
    insight: "The compiler can't help: both are just booleans.",
    code: "swap",
    active: ["customer", "sandwich"],
    packet: { edge: "c-s", label: `…, ${toasted}, ${cheese})`, tone: "danger" },
  });
  s.prop("sandwich", "cheese", toasted ? "yes" : "no", swapped ? "danger" : undefined);
  s.prop("sandwich", "toasted", cheese ? "yes" : "no", swapped ? "danger" : undefined);
  s.mem("lunch", swapped ? "wrong sandwich!" : "right, by luck", swapped ? "error" : "value");
  s.step({
    title: swapped ? "Wrong sandwich" : "Right sandwich, by luck",
    narrative: swapped
      ? `The customer wanted cheese: ${cheese ? "yes" : "no"}, toasted: ${toasted ? "yes" : "no"}, but got the opposite.`
      : "Both booleans had the same value, so the mix-up didn't matter this time. Flip one toggle to see it break.",
    insight: "Bugs like this compile fine and only show up on the plate.",
    code: "swap",
    active: ["sandwich"],
  });
  s.step({
    title: "Extra veggies? Add a 6th parameter",
    narrative: "A new option means a sixth parameter, and every existing `new Sandwich(…)` call must be fixed.",
    insight: "With a Builder, a new option is one new method and old orders keep working.",
    code: "todo",
    active: ["customer", "sandwich"],
  });
  return s.steps;
}

export const builder: PatternDefinition = {
  id: "builder",
  name: "Builder",
  category: "creational",
  tagline: "Order a sandwich one choice at a time",
  intent: "Put a complex object together step by step with clearly named calls, then get the finished object with build().",
  defaultConfig: { cheese: true, toasted: false },
  controls: [
    { type: "toggle", key: "cheese", label: "Cheese", icon: "sparkles" },
    { type: "toggle", key: "toasted", label: "Toasted", icon: "zap" },
  ],
  build,
  layout: "auto",
  preview: { nodes: [[12, 50], [50, 50], [88, 50]], edges: [[0, 1], [1, 2]] },
  snippets: () => import("./snippets/builder"),
  anti: {
    title: "One constructor, five parameters",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "An object has many optional parts, like a sandwich, a pizza order or an email with optional CC, attachments and so on.",
      "A constructor would need lots of `true`/`false` or `null` arguments that are easy to mix up.",
      "You want the finished object to be complete and unchangeable once made.",
    ],
    avoidWhen: [
      "The object has two or three fields: a normal constructor is clearer.",
      "Your language has named or default arguments that already make calls readable.",
      "The parts never change: a ready-made constant does the job.",
    ],
    related: [
      { id: "abstractFactory", note: "Abstract Factory hands back finished pieces in one go; Builder assembles one thing step by step." },
      { id: "prototype", note: "Prototype copies a ready-made object instead of building it from scratch." },
      { id: "composite", note: "A builder is handy for putting together a tree of parts." },
    ],
  },
  interview: {
    pitch:
      "Builder puts together an object with many options **one named step at a time**. For a sandwich you write `new SandwichBuilder(\"brown bread\").cheese().toast().build()`. That's much clearer than `Sandwich(\"brown\", \"paneer\", \"mint\", true, false)`, where nobody knows what `true` means. `build()` checks everything and returns a finished object.",
    followUps: [
      {
        level: "beginner",
        q: "Why not just use a constructor?",
        a: "With five values in a row, it's easy to swap two of them, and the compiler may not notice. Named steps say what each value is. You also skip the ones you don't need.",
      },
      {
        level: "beginner",
        q: "What does `build()` do?",
        a: "It's the last step. It takes everything you chose, checks it, and creates the real `Sandwich`. Before that, you only have a builder, not a sandwich.",
      },
      {
        level: "experienced",
        q: "How does each call return something you can chain?",
        a: "Each method changes the builder and then returns the builder itself (`return this`). That's why you can write `.cheese().toast()`. This style is called a **fluent interface**.",
      },
      {
        level: "experienced",
        q: "Where do you check that the sandwich is valid?",
        a: "In `build()`, because only then do you know all the choices. Put things that are **always required**, like bread, in the builder's constructor so they can't be forgotten. The finished sandwich should be **immutable**, so it stays valid.",
      },
      {
        level: "senior",
        q: "Python and Kotlin have named arguments. Do they still need Builder?",
        a: "Usually not. `Sandwich(bread=\"brown\", cheese=True)` is already clear. A builder still helps when the object is built **over time**, for example when parts are added in a loop or by different functions, or when rules depend on several options together.",
      },
      {
        level: "senior",
        q: "What can go wrong when a builder is shared or reused?",
        a: "A builder is **mutable**. If two threads use the same one, their choices mix. If you call `build()` twice, both sandwiches may share the same list of fillings. So make one builder per object, and **copy** lists inside `build()`.",
      },
    ],
    tradeoffs: [
      "Very readable calls, but one extra class to write and keep up to date.",
      "A forgotten step is found when the program runs, not when it compiles, unless you put it in the constructor.",
      "For two or three fields, a plain constructor is better.",
    ],
  },
  refactor: [
    {
      title: "Add a `SandwichBuilder`",
      narrative: "Create a builder that takes only the bread and remembers the rest.",
      insight: "The required part stays in the constructor; extras move out.",
      code: "start",
      add: ["builder"],
      wire: ["customer-builder"],
    },
    {
      title: "One named method per choice",
      narrative: "Replace the long call with `.filling()`, `.sauce()`, `.cheese()`, `.toast()`. The customer stops calling the 5-argument constructor.",
      insight: "Names replace positions, so the boolean mix-up is gone.",
      code: "cheese",
      cut: ["c-s"],
      add: ["customer"],
    },
    {
      title: "`build()` makes the sandwich",
      narrative: "Only the builder calls the `Sandwich` constructor, once everything is chosen.",
      insight: "The finished sandwich is always complete.",
      code: "build",
      add: ["sandwich"],
      wire: ["builder-sandwich"],
    },
  ],
};
