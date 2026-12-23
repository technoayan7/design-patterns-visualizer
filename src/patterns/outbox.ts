import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const STATES = ["down", "up"] as const;
type EmailState = (typeof STATES)[number];

const ITEM = "2 pizzas";
const NOTE = `'${ITEM}' confirmed!`;

function build(config: PatternConfig): SimStep[] {
  const email: EmailState = readString(config, "email", STATES, "down");
  const s = new Scene();

  s.uml("customer", 0, 0, {
    title: "Customer",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "inbox", value: "empty" }],
    methods: ["order()"],
  });
  s.uml("shop", 0, 0, {
    title: "Shop",
    stereotype: "class",
    icon: "cart",
    note: "never sends email itself",
    props: [{ key: "last order", value: "—" }],
    methods: ["placeOrder()"],
  });
  s.uml("notebook", 0, 0, {
    title: "Notebook",
    stereotype: "class",
    icon: "database",
    note: "one save writes both",
    props: [
      { key: "orders", value: "0" },
      { key: "outbox notes", value: "0" },
    ],
    methods: ["save()"],
  });
  s.uml("mailman", 0, 0, {
    title: "Mailman",
    stereotype: "class",
    icon: "mail",
    note: "reads notes, sends, crosses off",
    props: [{ key: "round", value: "0" }],
    methods: ["deliver()"],
  });
  s.uml("email", 0, 0, {
    title: "EmailService",
    stereotype: "external",
    icon: "send",
    props: [{ key: "status", value: email === "down" ? "down" : "up", tone: email === "down" ? "danger" : "success" }],
    methods: ["send()"],
  });
  s.edge("customer-shop", "customer", "shop", { label: "order" });
  s.edge("shop-notebook", "shop", "notebook", { label: "save(order, note)" });
  s.edge("mailman-notebook", "mailman", "notebook", { label: "read notes" });
  s.edge("mailman-email", "mailman", "email", { label: "send" });

  s.prop("shop", "last order", ITEM, "accent");
  s.step({
    title: `A customer orders ${ITEM}`,
    narrative: `The shop gets an order for **${ITEM}**. The customer must get an *order confirmed* email, no matter what.`,
    insight: "The order and the email must never get out of step: no order without an email, no email without an order.",
    code: "order",
    active: ["customer", "shop"],
    packet: { edge: "customer-shop", label: ITEM },
    calls: { customer: "order()", shop: "placeOrder()" },
  });

  s.prop("notebook", "orders", "1", "success");
  s.mem("orders", `[${ITEM}]`, "new");
  s.step({
    title: "Save the order…",
    narrative: "The shop writes the order into its `Notebook` (its database).",
    insight: "So far this is a normal save.",
    code: "save-order",
    active: ["shop", "notebook"],
    packet: { edge: "shop-notebook", label: "save(order, note)" },
    calls: { shop: "placeOrder()", notebook: "save()" },
  });

  s.prop("notebook", "outbox notes", `1 · "${NOTE}"`, "warning");
  s.mem("outbox", `["${NOTE}"]`, "new");
  s.step({
    title: "…and an outbox note, in the same save",
    narrative: "In the **same** `save()` it also writes a note: *email the customer*. Both are written, or neither is.",
    insight: "The shop doesn't send the email; it only promises to, in writing, together with the order.",
    code: "save-note",
    active: ["notebook"],
    calls: { notebook: "save()" },
  });

  s.prop("mailman", "round", "1");
  s.step({
    title: "The Mailman reads the notes",
    narrative: "Separately, the `Mailman` goes through the outbox notes still waiting to be sent.",
    insight: "Sending is now a separate job that can be repeated as often as needed.",
    code: "read",
    active: ["mailman", "notebook"],
    packet: { edge: "mailman-notebook", label: "1 note", reverse: true },
    calls: { mailman: "deliver()" },
  });

  if (email === "down") {
    s.mem("send", "failed", "error");
    s.step({
      title: "Email service is down",
      narrative: "The Mailman tries to send, but the email service is down. `send()` returns *false*.",
      insight: "This is exactly where a direct send would have lost the email forever.",
      code: "send",
      active: ["mailman", "email"],
      packet: { edge: "mailman-email", label: "down!", tone: "danger", reverse: true },
      calls: { mailman: "deliver()", email: "send()" },
    });
    s.step({
      title: "The note stays in the outbox",
      narrative: "Since the email didn't go out, the Mailman does **not** cross the note off. It's still waiting.",
      insight: "Nothing is lost: the note is safely written down next to the order.",
      code: "waiting",
      active: ["notebook", "mailman"],
    });
    s.prop("email", "status", "up", "success");
    s.step({
      title: "The email service comes back",
      narrative: "A few minutes later the email service is working again.",
      insight: "The shop didn't have to notice or do anything.",
      code: "back-up",
      active: ["email"],
    });
    s.prop("mailman", "round", "2");
    s.step({
      title: "The Mailman's next round",
      narrative: "On its next round the Mailman finds the same note still there and tries again.",
      insight: "The outbox turns a failed send into a *later* send, not a *never* send.",
      code: "round2",
      active: ["mailman", "notebook"],
      packet: { edge: "mailman-notebook", label: "1 note", reverse: true },
      calls: { mailman: "deliver()" },
    });
  }

  s.prop("customer", "inbox", NOTE, "success");
  s.mem("send", "ok");
  s.step({
    title: "Email sent",
    narrative: `${email === "down" ? "This time" : "The service is up, so"} \`send()\` works: the customer receives *${NOTE}*.`,
    insight: "The email goes out because the note was saved, not because everything happened to work at once.",
    code: "send",
    active: ["mailman", "email", "customer"],
    packet: { edge: "mailman-email", label: NOTE, tone: "success" },
    calls: { mailman: "deliver()", email: "send()" },
  });

  s.prop("notebook", "outbox notes", "0", "success");
  s.mem("outbox", "[]");
  s.step({
    title: "Cross the note off",
    narrative: "Only **after** a successful send does the Mailman remove the note. Notes waiting: 0.",
    insight: email === "down" ? "Switch *Email service* to up to see the quick path." : "Switch *Email service* to down to see the note survive an outage.",
    code: "cross-off",
    active: ["mailman", "notebook"],
    calls: { mailman: "deliver()" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("customer", 0, 0, {
    title: "Customer",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "inbox", value: "empty" }],
    methods: ["order()"],
  });
  s.uml("shop", 0, 0, {
    title: "Shop",
    stereotype: "god",
    icon: "cart",
    tone: "danger",
    note: "saves, then emails directly",
    props: [{ key: "last order", value: "—" }],
    methods: ["placeOrder()"],
  });
  s.uml("notebook", 0, 0, {
    title: "Notebook",
    stereotype: "class",
    icon: "database",
    props: [{ key: "orders", value: "0" }],
    methods: ["save()"],
  });
  s.uml("email", 0, 0, {
    title: "EmailService",
    stereotype: "external",
    icon: "send",
    props: [{ key: "status", value: "down", tone: "danger" }],
    methods: ["send()"],
  });
  s.edge("customer-shop", "customer", "shop", { label: "order" });
  s.edge("shop-notebook", "shop", "notebook", { variant: "chaos" });
  s.edge("shop-email", "shop", "email", { variant: "chaos" });

  s.prop("shop", "last order", ITEM);
  s.step({
    title: `A customer orders ${ITEM}`,
    narrative: "The order arrives at the shop.",
    insight: "The shop will do both jobs itself, one after the other.",
    code: "order",
    active: ["customer", "shop"],
    packet: { edge: "customer-shop", label: ITEM },
  });
  s.prop("notebook", "orders", "1", "success");
  s.step({
    title: "Save the order",
    narrative: "The order is saved. The pizzas will be made.",
    insight: "The first half worked.",
    code: "save",
    active: ["shop", "notebook"],
    packet: { edge: "shop-notebook", label: "save(order)" },
  });
  s.step({
    title: "Send the email right now",
    narrative: "Then the shop calls the email service directly, but it's **down**.",
    insight: "Two separate steps; only one of them made it.",
    code: "send",
    active: ["shop", "email"],
    packet: { edge: "shop-email", label: "down!", tone: "danger", reverse: true },
  });
  s.mem("email", "lost", "error");
  s.step({
    title: "The email is lost",
    narrative: "The shop prints an error and moves on. Nothing remembers that an email is still owed.",
    insight: "There's no record of the promise, so nobody can ever retry it.",
    code: "lost",
    active: ["shop"],
  });
  s.prop("customer", "inbox", "still empty…", "danger");
  s.step({
    title: "The customer never hears back",
    narrative: "Orders saved: 1. Emails sent: 0. The customer wonders if the order went through and orders again.",
    insight: "Saving data and sending a message as two unlinked steps will, sooner or later, leave them out of step.",
    code: "silent",
    active: ["customer"],
  });
  return s.steps;
}

export const outbox: PatternDefinition = {
  id: "outbox",
  name: "Transactional Outbox",
  category: "distributed",
  tagline: "Never lose the 'order confirmed' email",
  intent:
    "When saving data must also send a message, save the message as a note in the same save as the data. A separate worker later reads the notes, sends them, and crosses them off only once they've gone out.",
  defaultConfig: { email: "down" },
  controls: [
    {
      type: "select",
      key: "email",
      label: "Email service",
      options: [
        { value: "down", label: "Down at first", icon: "unplug" },
        { value: "up", label: "Up", icon: "send" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[6, 30], [30, 30], [55, 30], [78, 52], [95, 30]],
    edges: [[0, 1], [1, 2], [3, 2], [3, 4]],
  },
  snippets: () => import("./snippets/outbox"),
  anti: {
    title: "Save, then email directly",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Saving something must **always** be followed by a message: a confirmation email, a 'new order' alert to the kitchen.",
      "The message goes to a separate service that can be down for a while.",
      "Sending the same message twice is harmless, or the receiver can spot duplicates.",
    ],
    avoidWhen: [
      "Losing the occasional message is fine (a 'someone liked your post' ping).",
      "The data and the message can't be saved together in one place.",
      "You need the message to arrive instantly; the mailman adds a small delay.",
    ],
    related: [
      { id: "retry", note: "The mailman retries failed sends on every round; retry with backoff keeps those rounds polite." },
      { id: "saga", note: "Sagas use an outbox so the message that triggers the next step is never lost." },
      { id: "observer", note: "Like observer, others learn about a change, but via saved notes rather than direct calls." },
      { id: "paymentSystem", note: "Uses an outbox so a paid order can never go unnoticed." },
    ],
  },
  interview: {
    pitch:
      "The outbox solves one problem: saving data and sending a message are **two separate actions**, and a crash between them loses the message. So the shop saves the order **and** a note, *email the customer*, in the **same database transaction**. A separate worker, the mailman, reads the notes, sends them, and removes each one only after it has been sent.",
    followUps: [
      {
        level: "beginner",
        q: "What is the problem with saving and then sending?",
        a: "If the email service is down or the program crashes between the two, the order exists but no email goes out. Nothing remembers that an email is owed. The customer thinks it failed and orders again.",
      },
      {
        level: "beginner",
        q: "Why not send the email first and then save?",
        a: "Then the opposite can happen: the email says *order confirmed*, but saving fails and there's no order. Changing the order doesn't help. The two must be written **together**.",
      },
      {
        level: "experienced",
        q: "Can the customer get the email twice?",
        a: "Yes. The mailman may send it and crash before removing the note. After a restart, it sends it again. This is **at-least-once** delivery. Give each message an id, so the receiver can skip one it has already seen.",
      },
      {
        level: "experienced",
        q: "How does the mailman find new notes?",
        a: "**Polling**: ask the table every second or so for unsent notes. It's simple and works anywhere. Or **CDC** (change data capture): a tool like Debezium reads the database's own log and passes on each new row. It's faster and lighter on the database, but it's one more system to run.",
      },
      {
        level: "senior",
        q: "You run several mailmen. How do you avoid double work and keep the order?",
        a: "Let each one take rows with `SELECT … FOR UPDATE SKIP LOCKED`, so two workers never take the same row. But then messages can be sent **out of order**. If one customer's messages must stay in order, split the work by customer id, so that each customer has one worker.",
      },
      {
        level: "senior",
        q: "What do you watch in production?",
        a: "The **age of the oldest unsent note**. If it grows, the mailman is stuck or too slow. Also clean up sent rows, or the table grows forever. And plan for a **poison message** that always fails: after some tries, move it to a **dead-letter queue** so it doesn't block the rest.",
      },
    ],
    tradeoffs: [
      "No message is lost, but some may arrive twice, so receivers must handle that.",
      "Messages go out a little later than with a direct call.",
      "You get one more table and one more worker to run and watch.",
    ],
    numbers: [
      "Polling every second adds about half a second of delay on average",
      "CDC usually passes changes on in well under a second",
    ],
  },
  refactor: [
    {
      title: "Write a note in the same save",
      narrative: "The shop's `save()` now writes the order **and** an outbox note together.",
      insight: "The promise to send the email is stored with the order, so it can't be forgotten.",
      code: "save-note",
      add: ["notebook"],
      wire: ["shop-notebook"],
    },
    {
      title: "Stop emailing from the shop",
      narrative: "The direct call to the email service is removed. The shop only saves.",
      insight: "Placing an order no longer depends on the email service being up.",
      code: "save-order",
      cut: ["shop-email"],
      add: ["shop"],
    },
    {
      title: "Add a Mailman",
      narrative: "A separate `Mailman` reads the waiting notes and sends each email.",
      insight: "Sending becomes a job that can be repeated until it works.",
      code: "send",
      add: ["mailman"],
      wire: ["mailman-notebook", "mailman-email"],
    },
    {
      title: "Cross off only after sending",
      narrative: "A note is removed only once its email has actually gone out. Failed sends wait for the next round.",
      insight: "Crossing off last is what guarantees the email eventually arrives.",
      code: "cross-off",
      add: ["email"],
    },
  ],
};
