import { Scene } from "../patterns/scene";
import { ledgerCode, onceCode, outboxCode, sagaCode, stateCode } from "./paymentCode";
import type { Room, World } from "./types";

const STATES = { created: "Created", pending: "Pending", succeeded: "Succeeded", failed: "Failed" } as const;
type StateId = keyof typeof STATES;

function stateRoom(): Room {
  const s = new Scene();
  s.uml("pay", 0, 0, { title: "Payment pay_7", stereotype: "class", icon: "card", note: "asks its state what to do", props: [{ key: "state", value: "Created" }] });
  const notes: Record<StateId, string> = { created: "saved, nothing charged", pending: "waiting for the answer", succeeded: "paid, the end", failed: "declined, the end" };
  for (const id of Object.keys(STATES) as StateId[]) {
    s.uml(id, 0, 0, { title: STATES[id], stereotype: "class", icon: id === "succeeded" ? "shield" : id === "failed" ? "lock" : id === "pending" ? "timer" : "box", note: notes[id] });
  }
  s.edge("pay-created", "pay", "created");
  s.edge("created-pending", "created", "pending", { label: "charge" });
  s.edge("pending-succeeded", "pending", "succeeded", { label: "paid" });
  s.edge("pending-failed", "pending", "failed", { label: "declined" });
  const now = (id: StateId) => {
    s.prop("pay", "state", STATES[id], id === "succeeded" ? "success" : "accent");
    s.unedge("pay-created").unedge("pay-pending").unedge("pay-succeeded");
    s.edge(`pay-${id}`, "pay", id, { label: "now" });
  };
  now("created");
  s.step({
    title: "A payment is always in one state",
    narrative: "Every payment starts as **Created**. It's saved, but no money has moved. Each state is a small class that knows what is allowed.",
    insight: "The payment itself has no long list of ifs. It asks its state.",
    code: "start",
    active: ["pay", "created"],
  });
  now("pending");
  s.step({
    title: "Charge the card",
    narrative: "**Created** says yes: you may charge. The payment moves to **Pending** and waits for the card provider.",
    insight: "The state decides the next state, so there is only one way to get here.",
    code: "charge",
    active: ["pay", "created", "pending"],
    packet: { edge: "created-pending", label: "charge()" },
  });
  s.step({
    title: "Somebody tries to charge again",
    narrative: "A second request says *charge*. **Pending** says no, because we already wait for an answer. The customer can't pay twice.",
    insight: "Every state refuses by default. You only write down what is allowed.",
    code: "refuse",
    active: ["pay", "pending"],
    packet: { edge: "pay-pending", label: "charge() ✗", tone: "danger" },
  });
  now("succeeded");
  s.step({
    title: "The money arrived",
    narrative: "The provider says *paid*. The payment moves to **Succeeded**, and the shop can send the shoes.",
    insight: "Pending has two ways out: paid or declined. There is no third one.",
    code: "paid",
    active: ["pay", "pending", "succeeded"],
    packet: { edge: "pending-succeeded", label: "paid()", tone: "success" },
  });
  s.step({
    title: "An old message comes in late",
    narrative: "A late message says *declined*. **Succeeded** is the end, so it changes nothing. The order stays paid.",
    insight: "Messages can arrive late or twice. A final state keeps you safe from both.",
    code: "late",
    active: ["pay", "succeeded"],
    packet: { edge: "pay-succeeded", label: "declined() ignored", tone: "warning" },
  });
  return {
    box: "api",
    title: "One payment, one state at a time",
    example: "Think of a parcel. It's packed, then on its way, then delivered. A delivered parcel can't go back to packed.",
    lesson: "state",
    steps: s.steps,
    place: {
      wide: { pay: [0, 0], created: [0, 1], pending: [1, 1], succeeded: [2, 0], failed: [2, 1] },
      phone: { pay: [0, 0], created: [0, 1], pending: [1, 1], succeeded: [1, 0], failed: [1, 2] },
    },
    codeBox: "pay",
    code: stateCode,
  };
}

function outboxRoom(): Room {
  const s = new Scene();
  s.infra("api", 0, 0, { caption: "service", title: "Payment service", icon: "server", status: "up" });
  s.infra("db", 0, 0, { caption: "table", title: "Payments", icon: "database", props: [{ key: "pay_7", value: "PENDING" }] });
  s.infra("outbox", 0, 0, { caption: "table, same database", title: "Outbox", icon: "mail", props: [{ key: "to send", value: "0" }] });
  s.infra("relay", 0, 0, { caption: "small program", title: "Sender", icon: "send", status: "up" });
  s.infra("queue", 0, 0, { caption: "kafka · topic", title: "payment events", icon: "partition", props: [{ key: "events", value: "0" }] });
  s.edge("api-db", "api", "db");
  s.edge("api-outbox", "api", "outbox");
  s.edge("outbox-relay", "outbox", "relay");
  s.edge("relay-queue", "relay", "queue");
  s.step({
    title: "The gap between two steps",
    narrative: "The service must save *paid* **and** tell the others. If it crashes between the two, the money is taken but nobody sends the shoes.",
    insight: "A database and a queue can't be changed together in one step.",
    code: "gap",
    active: ["api", "db", "queue"],
  });
  s.prop("db", "pay_7", "SUCCEEDED", "success").prop("outbox", "to send", "1", "accent");
  s.step({
    title: "Write both in one go",
    narrative: "So the service writes the news into its own database, in a table called the **outbox**. State and news are saved in **one transaction**.",
    insight: "Both rows are saved, or none of them. There is no gap any more.",
    code: "save",
    active: ["api", "db", "outbox"],
    packet: { edge: "api-db", label: "SUCCEEDED", tone: "success" },
    traffic: [{ edge: "api-outbox", label: "news: paid", tone: "success" }],
  });
  s.patchInfra("api", { status: "down" });
  s.step({
    title: "The server crashes right after",
    narrative: "The Payment service dies. It doesn't matter: the news is already **written down** in the outbox.",
    insight: "Whatever is in the database survives a crash. Whatever is only in memory is gone.",
    code: "crash",
    active: ["outbox", "db"],
  });
  s.prop("queue", "events", "1", "success");
  s.step({
    title: "A small program sends the news",
    narrative: "The **sender** looks in the outbox again and again. It finds one row and puts it in the queue.",
    insight: "The sender knows nothing about payments. It only moves rows, so there is little that can break.",
    code: "send",
    active: ["outbox", "relay", "queue"],
    packet: { edge: "outbox-relay", label: "1 row" },
    traffic: [{ edge: "relay-queue", label: "pay_7 paid", tone: "success", delay: 0.8 }],
  });
  s.prop("outbox", "to send", "0", "success");
  s.step({
    title: "Only then tick it off",
    narrative: "After the queue has the event, the sender marks the row as sent. If it crashes before that, it simply sends the event **again**.",
    insight: "An event may arrive twice, but it never gets lost. Readers ignore a payment id they have already seen.",
    code: "tick",
    active: ["outbox", "relay"],
    packet: { edge: "outbox-relay", label: "sent ✓", tone: "success", reverse: true },
  });
  return {
    box: "queue",
    title: "How no message gets lost",
    example: "Before you leave your desk, you put the letter in your out tray. Even if you go home sick, somebody posts it.",
    lesson: "outbox",
    steps: s.steps,
    place: {
      wide: { api: [0, 0], db: [1, 0], outbox: [1, 1], relay: [2, 1], queue: [2, 0] },
      phone: { api: [0, 0], db: [1, 0], outbox: [0, 1], relay: [0, 2], queue: [1, 2] },
    },
    codeBox: "outbox",
    code: outboxCode,
  };
}

function onceRoom(): Room {
  const s = new Scene();
  s.infra("api", 0, 0, { caption: "our service", title: "Payment service", icon: "server", status: "up" });
  s.infra("door", 0, 0, { caption: "at the card provider", title: "Charge", icon: "card", status: "up" });
  s.infra("seen", 0, 0, { caption: "list of keys", title: "Seen before?", icon: "key", props: [{ key: "pay_7", value: "no" }] });
  s.infra("card", 0, 0, { caption: "bank account", title: "Customer's money", icon: "wallet", props: [{ key: "taken", value: "₹0" }] });
  s.edge("api-door", "api", "door");
  s.edge("door-seen", "door", "seen");
  s.edge("door-card", "door", "card");
  s.step({
    title: "Every request carries a key",
    narrative: "We ask for ₹2,000 and send our own payment id, `pay_7`, as the **key**. The provider first looks: have I seen this key?",
    insight: "We make the key before the first try. A key made for each try would be useless.",
    code: "ask",
    active: ["api", "door", "seen"],
    packet: { edge: "api-door", label: "₹2,000 · pay_7" },
    traffic: [{ edge: "door-seen", label: "pay_7?", delay: 0.9 }],
  });
  s.prop("card", "taken", "₹2,000", "accent").prop("seen", "pay_7", "paid ✓", "success");
  s.step({
    title: "A new key: take the money",
    narrative: "The key is new. The provider takes ₹2,000 and writes the answer **next to the key**.",
    insight: "Money and key are saved together. If only one were saved, a crash could still charge twice.",
    code: "take",
    active: ["door", "seen", "card"],
    packet: { edge: "door-card", label: "−₹2,000" },
    traffic: [{ edge: "door-seen", label: "paid ✓", tone: "success", delay: 0.5 }],
  });
  s.step({
    title: "The answer gets lost",
    narrative: "The provider says *paid*, but the network drops the answer. Our service hears nothing. Did it work? **We can't know.**",
    insight: "No answer doesn't mean no. This is the moment when bad systems charge twice.",
    code: "lost",
    active: ["api", "door"],
    packet: { edge: "api-door", label: "paid… lost", tone: "danger", reverse: true },
  });
  s.step({
    title: "Ask again with the same key",
    narrative: "So we simply ask again: ₹2,000, key `pay_7`. The provider **knows this key**. It takes no money and gives back the saved answer.",
    insight: "Now asking again is safe, once or a hundred times. This is called **idempotent**.",
    code: "again",
    active: ["api", "door", "seen"],
    packet: { edge: "api-door", label: "₹2,000 · pay_7" },
    traffic: [
      { edge: "door-seen", label: "seen: paid ✓", tone: "success", reverse: true, delay: 0.7 },
      { edge: "api-door", label: "paid ✓", tone: "success", reverse: true, delay: 1 },
    ],
  });
  s.step({
    title: "Two requests, one charge",
    narrative: "We asked twice, and the customer paid **once**. Both sides know that `pay_7` is paid.",
    insight: "Use this for anything that must not happen twice: money, emails, orders.",
    code: "done",
    active: ["api", "card"],
  });
  return {
    box: "bank",
    title: "Asked twice, charged once",
    example: "You give your coat away and get ticket 7. Show ticket 7 twice, and you get the same coat, not two coats.",
    lesson: "idempotency",
    steps: s.steps,
    place: {
      wide: { api: [0, 0], door: [1, 0], seen: [1, 1], card: [2, 0] },
      phone: { api: [0, 0], door: [0, 1], seen: [1, 1], card: [0, 2] },
    },
    codeBox: "door",
    code: onceCode,
  };
}

function ledgerRoom(): Room {
  const s = new Scene();
  s.infra("api", 0, 0, { caption: "service", title: "Payment service", icon: "server", status: "up" });
  s.infra("lines", 0, 0, { caption: "table, only grows", title: "Money lines", icon: "layers", props: [{ key: "lines", value: "0" }] });
  s.infra("provider", 0, 0, { caption: "account", title: "Card provider", icon: "card", props: [{ key: "owes us", value: "₹0" }] });
  s.infra("shop", 0, 0, { caption: "account", title: "The shop", icon: "cart", props: [{ key: "we owe it", value: "₹0" }] });
  s.infra("sum", 0, 0, { caption: "check", title: "All lines together", icon: "gauge", props: [{ key: "sum", value: "0", tone: "success" }] });
  s.edge("api-lines", "api", "lines");
  s.edge("lines-provider", "lines", "provider");
  s.edge("lines-shop", "lines", "shop");
  s.edge("lines-sum", "lines", "sum");
  s.step({
    title: "Money never appears from nowhere",
    narrative: "It always moves **from** one place **to** another. So every payment gets two lines, not one.",
    insight: "Banks have worked like this for more than 500 years. It's called double-entry bookkeeping.",
    code: "start",
    active: ["lines", "provider", "shop"],
  });
  s.prop("lines", "lines", "2", "accent").prop("provider", "owes us", "₹2,000", "accent").prop("shop", "we owe it", "₹2,000", "accent");
  s.step({
    title: "₹2,000 is paid: write two lines",
    narrative: "The card provider owes us **+2,000**. We owe the shop **−2,000**. Both lines are saved in one transaction.",
    insight: "Use whole numbers, such as 200,000 paise. Decimal numbers make tiny mistakes that add up.",
    code: "pay",
    active: ["api", "lines", "provider", "shop"],
    packet: { edge: "api-lines", label: "two lines" },
    traffic: [
      { edge: "lines-provider", label: "+2,000", tone: "success", delay: 0.8 },
      { edge: "lines-shop", label: "−2,000", tone: "success", delay: 0.8 },
    ],
  });
  s.step({
    title: "Together they are zero",
    narrative: "Add up all lines: +2,000 − 2,000 = **0**. That is always true when the books are right.",
    insight: "One simple sum checks millions of payments at once.",
    code: "sum",
    active: ["lines", "sum"],
    packet: { edge: "lines-sum", label: "= 0 ✓", tone: "success" },
  });
  s.prop("lines", "lines", "4", "accent").prop("provider", "owes us", "₹0", "accent").prop("shop", "we owe it", "₹0", "accent");
  s.step({
    title: "A refund is two new lines",
    narrative: "The shoes don't fit, so the customer gets the money back. We **never delete** the old lines. We add two that go the other way.",
    insight: "You can always see what happened, and when. That's what an auditor asks for.",
    code: "refund",
    active: ["api", "lines", "provider", "shop"],
    packet: { edge: "api-lines", label: "two more lines", tone: "warning" },
    traffic: [
      { edge: "lines-provider", label: "−2,000", tone: "warning", delay: 0.8 },
      { edge: "lines-shop", label: "+2,000", tone: "warning", delay: 0.8 },
    ],
  });
  s.prop("lines", "lines", "5", "danger").prop("sum", "sum", "500", "danger");
  s.step({
    title: "A bug forgets one line",
    narrative: "Somebody writes one line of 500 without the second one. The sum is **500, not zero**, so an alarm goes off the same day.",
    insight: "With only one number called *balance*, nobody would notice for months.",
    code: "alarm",
    active: ["lines", "sum"],
    packet: { edge: "lines-sum", label: "500 ✗", tone: "danger" },
  });
  return {
    box: "ledger",
    title: "Two lines for every move of money",
    example: "Think of a diary written with a pen. You never rub anything out. If something changes, you write a new line.",
    lesson: "transactions",
    steps: s.steps,
    place: {
      wide: { api: [0, 0], lines: [1, 0], sum: [1, 1], provider: [2, 0], shop: [2, 1] },
      phone: { api: [0, 0], lines: [0, 1], sum: [1, 1], provider: [0, 2], shop: [1, 2] },
    },
    codeBox: "lines",
    code: ledgerCode,
  };
}

function sagaRoom(): Room {
  const s = new Scene();
  s.infra("events", 0, 0, { caption: "kafka · topic", title: "payment events", icon: "partition" });
  s.infra("orders", 0, 0, { caption: "service", title: "Orders", icon: "package", status: "up", props: [{ key: "order 91", value: "waits" }] });
  s.infra("stock", 0, 0, { caption: "service", title: "Warehouse", icon: "box", status: "up", props: [{ key: "shoes left", value: "0" }] });
  s.infra("pay", 0, 0, { caption: "service", title: "Payment service", icon: "server", status: "up", props: [{ key: "pay_7", value: "paid" }] });
  s.edge("events-orders", "events", "orders");
  s.edge("orders-stock", "orders", "stock");
  s.edge("orders-pay", "orders", "pay");
  s.prop("orders", "order 91", "paid", "success");
  s.step({
    title: "The money is there",
    narrative: "Orders reads the event: `pay_7` is paid. Now three services must finish the job **together**.",
    insight: "Each service has its own database. One big transaction over all of them isn't possible.",
    code: "start",
    active: ["events", "orders"],
    packet: { edge: "events-orders", label: "pay_7 paid", tone: "success" },
  });
  s.step({
    title: "Ask the warehouse for the shoes",
    narrative: "The next step: keep one pair of shoes for order 91.",
    insight: "The work is cut into small steps. Each one is saved on its own.",
    code: "reserve",
    active: ["orders", "stock"],
    packet: { edge: "orders-stock", label: "keep 1 pair" },
  });
  s.patchInfra("stock", { status: "busy" });
  s.step({
    title: "No shoes left",
    narrative: "Somebody bought the last pair a second ago. The warehouse says **no**. But the customer has already paid!",
    insight: "Failures in the middle are normal. Plan them, just like the happy path.",
    code: "fail",
    active: ["orders", "stock"],
    packet: { edge: "orders-stock", label: "none left ✗", tone: "danger", reverse: true },
  });
  s.prop("pay", "pay_7", "refunded", "warning");
  s.step({
    title: "Undo the step before",
    narrative: "We can't turn back time. So Orders asks for the **opposite step**: give the ₹2,000 back.",
    insight: "Every step has an undo step: pay and refund, keep and release, book and cancel.",
    code: "undo",
    active: ["orders", "pay"],
    packet: { edge: "orders-pay", label: "refund pay_7", tone: "warning" },
  });
  s.prop("orders", "order 91", "cancelled", "neutral");
  s.step({
    title: "Everything fits again",
    narrative: "Order 91 is **cancelled**, and the money is back. The customer gets a message instead of a bad surprise.",
    insight: "Steps with undo steps are called a **saga**.",
    code: "end",
    active: ["orders"],
  });
  return {
    box: "orders",
    title: "Paid, but no shoes left",
    example: "You book a flight, then the hotel is full. You can't un-book the past, so you cancel the flight.",
    lesson: "saga",
    steps: s.steps,
    place: {
      wide: { events: [0, 0], orders: [1, 0], stock: [2, 0], pay: [2, 1] },
      phone: { events: [0, 0], orders: [0, 1], stock: [0, 2], pay: [1, 1] },
    },
    codeBox: "orders",
    code: sagaCode,
  };
}

/** The Payment System, with a room behind five of its boxes. */
export const paymentWorld: World = {
  lesson: "paymentSystem",
  place: {
    wide: { app: [0, 0], api: [1, 0], bank: [2, 0], queue: [0, 1], db: [1, 1], ledger: [2, 1], orders: [0, 2], recon: [2, 2] },
    phone: { app: [0, 0], api: [1, 0], bank: [0, 1], db: [1, 1], recon: [0, 2], ledger: [1, 2], queue: [0, 3], orders: [1, 3] },
  },
  rooms: [stateRoom(), onceRoom(), outboxRoom(), ledgerRoom(), sagaRoom()],
};
