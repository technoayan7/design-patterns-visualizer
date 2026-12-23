import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const PAY = "pay_7";

function build(config: PatternConfig): SimStep[] {
  const twice = readBool(config, "twice");
  const lost = readBool(config, "lost");
  const mismatch = readBool(config, "mismatch");
  const s = new Scene();

  s.infra("app", 0, 0, { caption: "client", title: "Shop page", icon: "cart", props: [{ key: "shoes", value: "₹2,000" }] });
  s.infra("api", 0, 0, { caption: "service", title: "Payment service", icon: "server", status: "up", props: [{ key: "card numbers", value: "never seen" }], load: 0.2 });
  s.infra("bank", 0, 0, { caption: "outside company", title: "Card provider", icon: "card", status: "up", props: [{ key: "charges", value: "0" }] });
  s.infra("db", 0, 0, { caption: "SQL database", title: "Payments", icon: "database", status: "up", props: [{ key: PAY, value: "—" }] });
  s.infra("ledger", 0, 0, { caption: "same SQL database", title: "Ledger", icon: "wallet", status: "up", props: [{ key: "sum of all lines", value: "₹0" }] });
  s.infra("queue", 0, 0, { caption: "kafka · topic", title: "payment events", icon: "partition", status: "up", props: [{ key: "waiting", value: "0" }] });
  s.infra("orders", 0, 0, { caption: "service", title: "Orders", icon: "package", status: "up", props: [{ key: "order 91", value: "waits for money" }] });
  s.infra("recon", 0, 0, { caption: "nightly job", title: "Compare books", icon: "shield", status: "up", props: [{ key: "differences", value: "—" }] });
  s.edge("app-api", "app", "api", { label: "HTTPS" });
  s.edge("api-bank", "api", "bank", { label: "charge" });
  s.edge("api-db", "api", "db", { label: "state" });
  s.edge("api-ledger", "api", "ledger", { label: "money lines" });
  s.edge("db-queue", "db", "queue", { label: "events" });
  s.edge("queue-orders", "queue", "orders");
  s.edge("recon-ledger", "recon", "ledger", { label: "our list" });
  s.edge("recon-bank", "recon", "bank", { label: "their list" });

  s.metric("payments", "12 / s", { tone: "success", bar: 0.05 }).metric("times charged", "0").metric("lost money", "₹0", { tone: "success" });
  s.mem("1 million payments a day", "≈ 12 per second", "value").mem(PAY, "not created yet", "null");
  s.step({
    title: "Start with the numbers",
    narrative: "One million payments a day sounds like a lot. It's only about **12 per second**, maybe 100 at the busiest time. One database can do that.",
    insight: "The hard part isn't speed, it's being **right**. No payment may get lost, and nobody may pay twice.",
    code: "size",
    active: ["app", "api"],
  });

  s.prop("app", "key", "k-91", "accent");
  s.prop("db", PAY, "CREATED", "accent");
  s.mem(PAY, "CREATED · key k-91", "new");
  s.step({
    title: "Write it down before touching money",
    narrative: `The shop page sends the order with a unique key, **k-91**. The service saves payment \`${PAY}\` as **CREATED** first. Nothing is charged yet.`,
    insight: "If the service crashes in the next step, there is a record that says: *look at this one*.",
    code: "create",
    active: ["app", "api", "db"],
    packet: { edge: "app-api", label: "pay ₹2,000 · k-91" },
    traffic: [{ edge: "api-db", label: "CREATED", tone: "success", delay: 0.6 }],
  });

  if (twice) {
    s.mem("second tap", `same key → ${PAY}`, "new");
    s.step({
      title: "The user taps Pay twice",
      narrative: `The page is slow, so the user taps again. The second request has the **same key**, k-91. The service finds \`${PAY}\` and returns it. No new payment is made.`,
      insight: "The database has a unique rule on the key, so even two taps at the same moment can't create two payments.",
      code: "twice",
      active: ["app", "api", "db"],
      packet: { edge: "app-api", label: "pay · k-91 again", tone: "warning" },
      traffic: [{ edge: "app-api", label: `${PAY}, still working`, tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  s.prop("db", PAY, "PENDING", "accent").prop("bank", "charges", "1", "accent");
  s.metric("times charged", "1", { tone: "success" });
  s.mem(PAY, "PENDING", "value");
  s.step({
    title: "Ask the card provider",
    narrative: `The service sets the state to **PENDING** and asks the provider to charge ₹2,000. It sends \`${PAY}\` as the key, so the provider can spot a repeat too.`,
    insight: "The card number goes from the user straight to the provider. We only get a token, so there's no card data for us to leak.",
    code: "charge",
    active: ["api", "bank", "db"],
    packet: { edge: "api-bank", label: `charge · ${PAY}` },
    traffic: [{ edge: "api-db", label: "PENDING", delay: 0.05 }],
  });

  if (lost) {
    s.mem(PAY, "PENDING: paid or not?", "error");
    s.step({
      title: "The answer never comes",
      narrative: "The provider charged the card, but its answer got **lost** on the way. Our service waits, and gives up after 10 seconds.",
      insight: "No answer is **not** the same as *failed*. If you mark it failed and charge again under a new key, the user pays twice.",
      code: "lost",
      active: ["api", "bank"],
      packet: { edge: "api-bank", label: "no answer", tone: "danger", reverse: true },
    });
    s.step({
      title: "Don't guess, ask",
      narrative: `The payment stays **PENDING**. A small job asks the provider: *what happened to ${PAY}?* The answer: **it was paid**.`,
      insight: "The provider also calls us by itself when something changes (a *webhook*). Whichever comes first settles it, and the second one is ignored.",
      code: "ask",
      active: ["api", "bank"],
      packet: { edge: "api-bank", label: `status of ${PAY}?` },
      traffic: [{ edge: "api-bank", label: "paid ✓", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  s.prop("db", PAY, "SUCCEEDED", "success");
  s.prop("ledger", "card provider", "+2,000", "success").prop("ledger", "shop", "−2,000", "success");
  s.mem(PAY, "SUCCEEDED", "new");
  s.step({
    title: "Two lines for every payment",
    narrative: "The provider now owes us ₹2,000, and we owe the shop ₹2,000. The **ledger** gets both lines, and together they are **zero**.",
    insight: "Lines are only added, never changed. A refund is two new lines. If the sum isn't zero, something is wrong.",
    code: "ledger",
    active: ["api", "db", "ledger"],
    packet: { edge: "api-ledger", label: "+2,000 / −2,000", tone: "success" },
    traffic: [
      ...(lost ? [] : [{ edge: "api-bank", label: "paid ✓", tone: "success" as const, reverse: true }]),
      { edge: "api-db", label: "SUCCEEDED", tone: "success" as const, delay: 0.4 },
    ],
  });

  s.prop("queue", "waiting", "1", "accent");
  s.prop("app", "status", "paid ✓", "success");
  s.step({
    title: "Save the news in the same step",
    narrative: "The new state, the ledger lines and a *payment succeeded* event are saved in **one transaction**. Then the event goes to the queue.",
    insight: "All or nothing. We never have a paid order that nobody hears about. This is the *outbox* idea.",
    code: "outbox",
    active: ["db", "queue", "app"],
    packet: { edge: "db-queue", label: "payment succeeded", tone: "success" },
    traffic: [{ edge: "app-api", label: "paid ✓", tone: "success", reverse: true, delay: 0.3 }],
  });

  s.prop("queue", "waiting", "0").prop("orders", "order 91", "paid, pack it", "success");
  s.step({
    title: "Orders gets the news and ships",
    narrative: "The order service reads the event and marks order 91 as paid. The receipt email and the stats read the same event.",
    insight: "Payment doesn't wait for any of them. If the order service is down, the event waits in the queue.",
    code: "ship",
    active: ["queue", "orders"],
    packet: { edge: "queue-orders", label: PAY, tone: "success" },
  });

  s.prop("recon", "differences", mismatch ? "1 found" : "0", mismatch ? "danger" : "success");
  s.step({
    title: "Compare the books every night",
    narrative: `The provider sends a list of all charges. A nightly job compares it with our ledger, line by line.${mismatch ? " Tonight **one is missing** on our side." : " Tonight everything **matches**."}`,
    insight: "This is called **reconciliation**. It finds every mistake that all the other steps missed.",
    code: "recon",
    active: ["recon", "ledger", "bank"],
    packet: { edge: "recon-ledger", label: "our list", reverse: true },
    traffic: [{ edge: "recon-bank", label: "their list", reverse: true, delay: 0.1 }],
  });

  if (mismatch) {
    s.prop("recon", "differences", "0, fixed", "success");
    s.mem("pay_3", "charged there, FAILED here → refunded", "new");
    s.step({
      title: "One charge we didn't know about",
      narrative: "The provider charged `pay_3`, but we had marked it as **FAILED**. The shoes were never sent, so the job starts a **refund** and writes it in the ledger.",
      insight: "Small, clear cases are fixed by the job. Everything else goes on a list for a person to look at.",
      code: "repair",
      active: ["recon", "ledger", "bank"],
      packet: { edge: "recon-bank", label: "refund pay_3", tone: "warning" },
      traffic: [{ edge: "recon-ledger", label: "2 new lines", tone: "success", delay: 0.4 }],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("app", 0, 0, { caption: "client", title: "Shop page", icon: "cart", props: [{ key: "shoes", value: "₹2,000" }] });
  s.infra("api", 0, 0, { caption: "service", title: "Shop server", icon: "server", status: "up", props: [{ key: "does", value: "charge, then save" }] });
  s.infra("bank", 0, 0, { caption: "outside company", title: "Card provider", icon: "card", status: "up", props: [{ key: "charges", value: "0" }] });
  s.infra("db", 0, 0, { caption: "SQL database", title: "Balances", icon: "database", status: "up", props: [{ key: "shop", value: "₹10,000" }] });
  s.edge("app-api-x", "app", "api", { variant: "chaos" });
  s.edge("api-bank-x", "api", "bank", { variant: "chaos", label: "charge first" });
  s.edge("api-db-x", "api", "db", { variant: "chaos" });
  s.metric("times charged", "0");
  s.prop("bank", "charges", "1", "warning");
  s.metric("times charged", "1", { tone: "warning" });
  s.step({
    title: "Charge first, save later",
    narrative: "The server charges the card right away. It plans to write the order to the database **after** that.",
    insight: "Between these two steps, the only proof of the payment is in the server's memory.",
    code: "charge",
    active: ["app", "api", "bank"],
    packet: { edge: "app-api-x", label: "pay ₹2,000" },
    traffic: [{ edge: "api-bank-x", label: "charge", tone: "warning", delay: 0.6 }],
  });
  s.patchInfra("api", { status: "down" });
  s.mem("order 91", "no trace of it", "error");
  s.step({
    title: "The server crashes in between",
    narrative: "The card is charged, and then the server dies. The database knows **nothing** about it. The user paid and gets no shoes.",
    insight: "Nobody can even look it up. The support team sees an empty page.",
    code: "crash",
    active: ["api", "db"],
  });
  s.patchInfra("api", { status: "up" });
  s.prop("bank", "charges", "2", "danger");
  s.metric("times charged", "2", { tone: "danger", bar: 1 });
  s.step({
    title: "The user tries again",
    narrative: "The page shows an error, so the user presses **Pay** once more. The server has no idea that this is a repeat, and charges **again**.",
    insight: "Without a key for each payment, a retry looks just like a new order.",
    code: "again",
    active: ["app", "api", "bank"],
    packet: { edge: "app-api-x", label: "pay again", tone: "danger" },
    traffic: [{ edge: "api-bank-x", label: "charge #2", tone: "danger", delay: 0.6 }],
  });
  s.prop("db", "shop", "₹12,000, or 14,000?", "danger");
  s.mem("balance", "overwritten, no history", "error");
  s.step({
    title: "One number, no history",
    narrative: "The database keeps only one number: the shop's balance. Each payment **overwrites** it. When it's wrong, nobody can say since when, or why.",
    insight: "Two updates at the same moment can also wipe each other out. And money kept as decimals like `0.1 + 0.2` slowly drifts.",
    code: "balance",
    active: ["api", "db"],
    packet: { edge: "api-db-x", label: "new balance", tone: "danger" },
  });
  return s.steps;
}

export const paymentSystem: PatternDefinition = {
  id: "paymentSystem",
  name: "Design a Payment System",
  category: "caseStudies",
  tagline: "Take the money once, and never lose track of it",
  intent: "Take card payments for a shop without charging twice or losing a payment, even when servers crash and answers get lost.",
  controls: [
    { type: "toggle", key: "twice", label: "Tap Pay twice", icon: "phone" },
    { type: "toggle", key: "lost", label: "The answer gets lost", icon: "unplug" },
    { type: "toggle", key: "mismatch", label: "The books don't match", icon: "shield" },
  ],
  defaultConfig: { twice: false, lost: false, mismatch: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 50], [32, 50], [58, 15], [58, 50], [58, 85], [78, 50], [94, 50]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [3, 5], [5, 6]],
  },
  snippets: () => import("./snippets/paymentSystem"),
  anti: { title: "Charge first, save later", build: buildAnti },
  guide: {
    useWhen: [
      "An interviewer asks for a payment system, a wallet, or the checkout of a shop.",
      "You call an outside company, and a lost or doubled call costs real money.",
      "You must be able to explain every rupee, months later.",
    ],
    avoidWhen: [
      "You run a small shop. Use a payment company's ready-made checkout page and keep only the order state.",
      "Don't store card numbers yourself. The security rules for that (PCI DSS) are long and strict.",
      "Don't use a queue *instead* of saving the payment. Save first, then tell others.",
    ],
    related: [
      { id: "idempotency", note: "The key that makes a second tap harmless. This design uses it twice: from the shop, and to the provider." },
      { id: "outbox", note: "Saves the payment and its event together, so no news gets lost." },
      { id: "saga", note: "If a later step fails, such as *no shoes left*, a refund undoes the payment." },
      { id: "state", note: "CREATED → PENDING → SUCCEEDED or FAILED: only some moves are allowed." },
    ],
  },
  interview: {
    pitch:
      "Speed isn't the hard part; being right is. I **save the payment first**, with a unique key, so a second tap can't create a second payment. Then I call the card provider with my own payment id. No answer means **unknown**, so I ask for the status and don't charge again. When it's paid, I save the state, two **ledger** lines and an event in one transaction. Every night a job compares our ledger with the provider's list.",
    followUps: [
      {
        level: "beginner",
        q: "How do you make sure nobody pays twice?",
        a: "Each payment gets a **unique key**, made before the first try. Every retry sends the same key. The database allows each key only once, and the provider gets a key from us too. So a repeat finds the first payment instead of starting a new one.",
      },
      {
        level: "beginner",
        q: "Why save the payment before calling the bank?",
        a: "Because we may crash during the call. With a saved **PENDING** record, a job can find it later and ask the bank what happened. Without it, money is gone and nobody knows.",
      },
      {
        level: "experienced",
        q: "What is a double-entry ledger, and why use one?",
        a: "Every money move is written as **two or more lines** that add up to zero: where it came from and where it went. Lines are never changed. You can work out any balance from them, prove how it got there, and spot mistakes because the sum isn't zero.",
      },
      {
        level: "experienced",
        q: "How should you store an amount of money?",
        a: "As a whole number of the smallest unit: ₹20.50 is `2050` paise, plus the currency. Never use floating point, because `0.1 + 0.2` isn't exactly `0.3`. Not every currency has two decimals: the yen has none, and the Kuwaiti dinar has three.",
      },
      {
        level: "experienced",
        q: "The provider's webhook comes twice, or before your own call returns. What now?",
        a: "Check its signature first. Then treat it as *something changed* and move the state only in allowed steps: PENDING → SUCCEEDED once. A second one finds the payment already done and changes nothing. If the order looks strange, ask the provider for the current status.",
      },
      {
        level: "senior",
        q: "How do you use two card providers?",
        a: "A small routing layer picks one by cost, card type and how well it's working right now. The rule that matters: after a **timeout**, don't try the second provider until you know what the first one did, or the user may pay both. After a clear **no**, such as *provider down*, trying the other one is fine.",
      },
      {
        level: "senior",
        q: "One big seller gets thousands of payments a minute. What breaks?",
        a: "If each payment updates one *balance* row, they all wait for the same lock. So only **add** ledger lines, which don't block each other, and work out the balance every few seconds. If you must check the balance on each payment, split it into several rows and add them up.",
      },
      {
        level: "senior",
        q: "How would you shard this, and what must stay together?",
        a: "Later than you think: 100 payments a second fits on one database. When needed, shard by **seller**, so a payment, its ledger lines and its event stay in one transaction. A payment between two shards needs a saga with an in-between account. Keep the unique key in the same shard too, or the double-payment check stops working.",
      },
    ],
    tradeoffs: [
      "Saving every step makes a payment a little slower, but you can always find out what happened.",
      "A ledger takes more space than one balance, but it can prove every number.",
      "Waiting on an unknown payment annoys the user; guessing can charge them twice.",
    ],
    numbers: [
      "1 million payments a day ≈ 12 per second; plan for 10 times that at the peak",
      "A card charge often takes 1–3 seconds, so set a timeout and keep the page informed",
      "Amounts: whole numbers in the smallest unit, never floating point",
    ],
  },
  refactor: [
    {
      title: "Save first, with a key",
      narrative: "Every payment is written down as CREATED, with a unique key, before any money moves.",
      insight: "A crash now leaves a trace, and a second tap finds the first payment.",
      code: "create",
      cut: ["app-api-x", "api-db-x"],
      add: ["app", "api", "db"],
      wire: ["app-api", "api-db"],
    },
    {
      title: "Send your own id to the provider",
      narrative: "The charge carries our payment id. If the answer gets lost, we can ask: *what happened to pay_7?*",
      insight: "\"I don't know\" becomes a state you can handle, not a guess.",
      code: "charge",
      cut: ["api-bank-x"],
      add: ["bank"],
      wire: ["api-bank"],
    },
    {
      title: "Replace the balance with a ledger",
      narrative: "Each payment adds two lines that sum to zero. Nothing is ever overwritten.",
      insight: "Now you can explain every number, even a year later.",
      code: "ledger",
      add: ["ledger"],
      wire: ["api-ledger"],
    },
    {
      title: "Tell the others through a queue",
      narrative: "The event is saved in the same transaction as the payment. Orders, emails and stats read it from the queue.",
      insight: "A slow email server can't slow down a payment.",
      code: "outbox",
      add: ["queue", "orders"],
      wire: ["db-queue", "queue-orders"],
    },
    {
      title: "Compare the books every night",
      narrative: "A job checks our ledger against the provider's list and reports every difference.",
      insight: "It's the safety net under everything else.",
      code: "recon",
      add: ["recon"],
      wire: ["recon-ledger", "recon-bank"],
    },
  ],
};
