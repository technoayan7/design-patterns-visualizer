import { Scene, readBool, readList } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const DISHES = ["Pizza", "Pasta", "Dosa", "Ice Cream"] as const;
type Dish = (typeof DISHES)[number];
const PRICE: Record<Dish, number> = { Pizza: 250, Pasta: 220, Dosa: 120, "Ice Cream": 90 };
const DEFAULT_DISHES: Dish[] = ["Pizza", "Pasta"];

function readDishes(config: PatternConfig): Dish[] {
  const list = readList(config, "dishes", DISHES);
  return list.length ? list : DEFAULT_DISHES;
}

const bill = (dishes: Dish[]) => `₹${dishes.reduce((sum, d) => sum + PRICE[d], 0)}`;
const slipList = (dishes: Dish[]) => (dishes.length ? `[${dishes.join(", ")}]` : "[]");

function build(config: PatternConfig): SimStep[] {
  const ordered = readDishes(config);
  const cancel = readBool(config, "cancel", false) && ordered.length > 1;
  const cooked = cancel ? ordered.slice(0, -1) : ordered;
  const s = new Scene();

  s.uml("guest", 0, 0, { title: "Guest", stereotype: "client", icon: "message", props: [{ key: "wants", value: ordered.join(", ") }], methods: ["order()"] });
  s.uml("waiter", 0, 0, {
    title: "Waiter",
    stereotype: "class",
    icon: "send",
    props: [{ key: "slips", value: "[]" }, { key: "bill", value: "₹0" }],
    methods: ["takeOrder()", "cancelLast()", "sendToKitchen()"],
  });
  s.uml("chef", 0, 0, { title: "Chef", stereotype: "class", icon: "factory", props: [{ key: "cooking", value: "nothing" }], methods: ["cook()"] });
  s.mem("chef", "new Chef()", "new").mem("waiter.slips", "[]", "new");
  s.step({
    title: "A waiter and a chef",
    narrative: "The `Chef` knows how to cook. The `Waiter` has an empty pile of order slips. They haven't talked yet.",
    insight: "The waiter will never cook, and the chef will never take orders.",
    code: "new",
    active: ["waiter", "chef"],
  });

  s.uml("slip", 0, 0, {
    title: "OrderSlip",
    stereotype: "class",
    icon: "code",
    note: "implements Command",
    props: [{ key: "dish", value: ordered[0] }, { key: "for", value: "Chef" }],
    methods: ["execute()"],
  });
  s.edge("slip-chef", "slip", "chef", { label: "cook()" });
  s.step({
    title: "The order slip is the command",
    narrative: "An `OrderSlip` is a little object that remembers *one* dish and *which chef* should cook it. Its only button is `execute()`.",
    insight: "Turning a request into an object means you can keep it, list it, or throw it away.",
    code: "slip",
    active: ["slip", "chef"],
  });

  s.edge("guest-waiter", "guest", "waiter", { label: "order" });
  s.edge("waiter-slip", "waiter", "slip", { label: "keeps" });
  const first = ordered[0];
  s.prop("waiter", "slips", slipList([first]), "success").prop("waiter", "bill", bill([first]));
  s.mem("waiter.slips", slipList([first]), "value");
  s.step({
    title: `Guest orders ${first}`,
    narrative: `The guest says **"${first}, please"**. The waiter writes an \`OrderSlip\` and puts it on the pile. Nothing is cooked yet.`,
    insight: "Writing it down first means the kitchen can work later, in order.",
    code: "order",
    active: ["guest", "waiter"],
    packet: { edge: "guest-waiter", label: first },
    calls: { guest: "order()", waiter: "takeOrder()" },
  });

  if (ordered.length > 1) {
    const rest = ordered.slice(1);
    s.prop("waiter", "slips", slipList(ordered), "success").prop("waiter", "bill", bill(ordered));
    s.mem("waiter.slips", slipList(ordered), "value");
    s.step({
      title: `More slips: ${rest.join(", ")}`,
      narrative: `Each new dish is one more slip on the pile — **${ordered.length} slips**, bill **${bill(ordered)}**.`,
      insight: "The pile is just a list of commands waiting to run.",
      code: "take",
      active: ["guest", "waiter"],
      packet: { edge: "guest-waiter", label: rest.join(", ") },
      calls: { waiter: "takeOrder()" },
    });
  }

  if (cancel) {
    const dropped = ordered[ordered.length - 1];
    s.prop("waiter", "slips", slipList(cooked), "warning").prop("waiter", "bill", bill(cooked));
    s.prop("guest", "wants", cooked.join(", "));
    s.mem("waiter.slips", slipList(cooked), "value").mem("cancelled", dropped, "null");
    s.step({
      title: `"Actually, no ${dropped}!"`,
      narrative: `The guest changes their mind. The waiter simply tears up the last slip — **${dropped}** is gone and the bill drops to **${bill(cooked)}**.`,
      insight: "Because orders are objects in a list, undo is just removing one.",
      code: "undo",
      active: ["guest", "waiter"],
      packet: { edge: "guest-waiter", label: `cancel ${dropped}`, tone: "warning" },
      calls: { waiter: "cancelLast()" },
    });
  }

  s.step({
    title: "Send the slips to the kitchen",
    narrative: "The waiter walks the pile to the kitchen and calls `execute()` on each slip. The waiter doesn't know any recipes.",
    insight: "The waiter only knows *slips*, so new kinds of orders need no waiter changes.",
    code: "kitchen",
    active: ["waiter", "slip"],
    packet: { edge: "waiter-slip", label: "execute()" },
    calls: { waiter: "sendToKitchen()", slip: "execute()" },
  });

  s.prop("chef", "cooking", cooked.join(", "), "success");
  s.prop("slip", "dish", cooked.join(" → "));
  s.mem("cooked", cooked.join(", "), "value");
  s.step({
    title: `Chef cooks ${cooked.join(", ")}`,
    narrative: `Each slip calls \`chef.cook(dish)\`, one after another. ${cancel ? "The cancelled dish never reaches the chef." : "Try *Cancel last dish* to see undo."}`,
    insight: "The slip connects *who asked* to *who does it* without them knowing each other.",
    code: "cook",
    active: ["slip", "chef"],
    packet: { edge: "slip-chef", label: `cook(${cooked[0]})`, tone: "success" },
    calls: { slip: "execute()", chef: "cook()" },
  });

  s.prop("waiter", "slips", "[]").prop("guest", "eats", cooked.join(", "), "success");
  s.mem("waiter.slips", "[]", "value");
  s.step({
    title: "Food served, pile cleared",
    narrative: `The guest gets **${cooked.join(", ")}** for **${bill(cooked)}**, and the waiter's pile is empty for the next table.`,
    insight: "Queue, cancel, or replay — all for free once a request is an object.",
    code: "send",
    active: ["guest", "waiter", "chef"],
    calls: { waiter: "sendToKitchen()" },
  });
  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const ordered = readDishes(config);
  const last = ordered[ordered.length - 1];
  const s = new Scene();
  s.uml("guest", 0, 0, { title: "Guest", stereotype: "client", icon: "message", props: [{ key: "wants", value: ordered.join(", ") }], methods: ["order()"] });
  s.uml("waiter", 0, 0, {
    title: "Waiter",
    stereotype: "god",
    icon: "send",
    tone: "danger",
    note: "shouts straight to the chef",
    props: [{ key: "record", value: "none", tone: "danger" }],
    methods: ["takeOrder()"],
  });
  s.uml("chef", 0, 0, { title: "Chef", stereotype: "class", icon: "factory", props: [{ key: "cooking", value: "nothing" }], methods: ["cook()"] });
  s.edge("guest-waiter", "guest", "waiter", { variant: "chaos", label: "order" });
  s.edge("waiter-chef", "waiter", "chef", { variant: "chaos", label: "cook() now!" });
  s.mem("waiter.chef", "Chef (hard-wired)", "error");
  s.step({
    title: "The waiter owns the chef",
    narrative: "The `Waiter` creates its own `Chef` and calls `cook()` the moment a guest speaks. No slip, no list.",
    insight: "The waiter is glued to this one chef.",
    code: "hard",
    active: ["waiter", "chef"],
  });
  s.prop("chef", "cooking", ordered[0], "warning");
  s.step({
    title: `"${ordered[0]}!" — cooked immediately`,
    narrative: `The guest says **${ordered[0]}**, the waiter shouts it to the chef, and the pan is already on the fire.`,
    insight: "There is no gap between asking and doing.",
    code: "shout",
    active: ["guest", "waiter", "chef"],
    packet: { edge: "waiter-chef", label: `cook(${ordered[0]})`, tone: "danger" },
    calls: { waiter: "takeOrder()", chef: "cook()" },
  });
  s.prop("chef", "cooking", ordered.join(", "), "warning");
  s.step({
    title: "Every dish goes straight to the pan",
    narrative: `${ordered.slice(1).join(", ")} ${ordered.length > 2 ? "are" : "is"} shouted too. Nobody wrote anything down.`,
    insight: "Without a record there is nothing to count, queue or replay.",
    code: "order",
    active: ["guest", "waiter", "chef"],
    packet: { edge: "guest-waiter", label: ordered.slice(1).join(", "), tone: "danger" },
    calls: { waiter: "takeOrder()" },
  });
  s.prop("guest", "wants", `cancel ${last}`, "danger");
  s.mem("cancel", `${last}: already cooking`, "error");
  s.step({
    title: `"Cancel the ${last}!" — too late`,
    narrative: `The guest changes their mind, but **${last}** is already cooking and there's no slip to tear up.`,
    insight: "With command objects, cancel is just removing the last slip from the list.",
    code: "broken",
    active: ["guest", "waiter", "chef"],
    packet: { edge: "guest-waiter", label: `cancel ${last}?`, tone: "danger" },
  });
  return s.steps;
}

export const command: PatternDefinition = {
  id: "command",
  name: "Command",
  category: "behavioral",
  tagline: "A waiter's order slips: queue them, cancel the last one",
  intent: "Wrap a request in an object (like an order slip) so you can store it, queue it, cancel it, or run it later — without the person asking knowing who does the work.",
  defaultConfig: { dishes: [...DEFAULT_DISHES], cancel: false },
  controls: [
    { type: "append", key: "dishes", label: "Add Dosa", icon: "cart", value: "Dosa", max: 4 },
    { type: "append", key: "dishes", label: "Add Ice Cream", icon: "cart", value: "Ice Cream", max: 4 },
    { type: "toggle", key: "cancel", label: "Cancel last dish", icon: "reset" },
    { type: "reset", key: "dishes", label: "New table", icon: "reset", to: [...DEFAULT_DISHES] },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 50], [37, 50], [63, 50], [90, 50]],
    edges: [[0, 1], [1, 2], [2, 3]],
  },
  snippets: () => import("./snippets/command"),
  anti: {
    title: "Waiter shouts straight to the chef",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "You want undo / cancel, like *Ctrl+Z* in an editor.",
      "Requests should wait in a queue and run later, in order.",
      "The one who asks shouldn't know who does the work (a button shouldn't know about the database).",
    ],
    avoidWhen: [
      "You just call one method once, right now — a direct call is simpler.",
      "Undo is impossible anyway (an email already sent) — the slip adds nothing.",
      "Lots of tiny command classes for trivial actions make code harder to follow; a function or lambda may be enough.",
    ],
    related: [
      { id: "memento", note: "Command remembers *what to do*; Memento remembers *how things were*, often used together for undo." },
      { id: "chain", note: "A command can travel down a chain until someone handles it." },
      { id: "strategy", note: "Both wrap behaviour in an object; Strategy picks *how* to do it, Command records *a request* to run." },
    ],
  },
  interview: {
    pitch:
      "Command turns a request into **an object you can keep**. The waiter writes an `OrderSlip` with the dish and the chef, and its only button is `execute()`. Because it's an object, you can put it in a list, cancel it or run it later. The waiter doesn't need to know how to cook.",
    followUps: [
      {
        level: "beginner",
        q: "What can you do with a slip that you can't do with a direct call?",
        a: "A direct call happens now and is gone. A slip can **wait** in a list, be **removed** before it runs, be run **later**, or be saved so you know what was ordered.",
      },
      {
        level: "beginner",
        q: "Who are the parts in this pattern?",
        a: "The **invoker** holds the slips and runs them (the waiter). The **receiver** does the real work (the chef). The **command** links them (the slip). The guest is the **client** who starts it.",
      },
      {
        level: "experienced",
        q: "How do you add undo for things already done?",
        a: "Give each command an `undo()` and keep a **history** list. To undo, take the last command and call its `undo()`. The command must save what it needs first: to undo *delete text*, it must remember the deleted text. A second list gives you redo.",
      },
      {
        level: "experienced",
        q: "Isn't this just a function?",
        a: "For simple cases, yes. A list of small functions (**lambdas**) works fine. Use a class when the command needs more than *run*: undo, a name for the log, a priority, or being saved to disk.",
      },
      {
        level: "senior",
        q: "How does this idea scale to a job queue across servers?",
        a: "Save the command as **data**: a type and its values, not a live object. Workers read it and run it. Now a job can run **twice** after a crash, so it must be **idempotent**. Old jobs may also meet new code, so give the format a version and keep new code able to read old jobs.",
      },
      {
        level: "senior",
        q: "Commands vs events: what's the difference, and why does it matter?",
        a: "A **command** is a request: *cook the pasta*. It has one receiver, and it can be refused. An **event** is a fact: *pasta was cooked*. Anyone may listen, and nobody can refuse it. Mixing them up hides who is responsible when something fails.",
      },
    ],
    tradeoffs: [
      "Queue, cancel and undo become easy, but you write more small classes.",
      "The one who asks and the one who works don't know each other, so it takes longer to follow the code.",
      "Undo is only as good as what you save, and some actions, like a sent email, can't be undone.",
    ],
  },
  refactor: [
    {
      title: "Write it on an `OrderSlip`",
      narrative: "Create an `OrderSlip` that remembers the dish and the chef, with one method: `execute()`.",
      insight: "The request is now a thing you can hold, not a shout.",
      code: "slip",
      add: ["slip"],
      wire: ["slip-chef"],
    },
    {
      title: "The waiter keeps a pile of slips",
      narrative: "The waiter stops calling the chef directly. `takeOrder()` just adds a slip to a list.",
      insight: "Asking and doing are now separated in time.",
      code: "take",
      cut: ["waiter-chef"],
      add: ["waiter"],
      wire: ["waiter-slip"],
    },
    {
      title: "Cancel becomes one line",
      narrative: "Because orders sit in a list, `cancelLast()` simply removes the last slip before it reaches the kitchen.",
      insight: "Undo comes almost for free once requests are objects.",
      code: "cancel",
      add: ["guest"],
      wire: ["guest-waiter"],
    },
  ],
};
