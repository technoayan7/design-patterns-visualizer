import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const KEY = "k-7f3a";

function client(s: Scene) {
  s.infra("app", 0, 0, {
    caption: "client",
    title: "Shop app",
    icon: "phone",
    props: [{ key: "status", value: "—" }],
  });
  s.infra("api", 0, 0, { caption: "server", title: "payment-api", icon: "server", status: "up", props: [{ key: "requests", value: "0" }], load: 0.1 });
  s.infra("bank", 0, 0, {
    caption: "payment provider",
    title: "Card network",
    icon: "card",
    props: [
      { key: "charges", value: "0" },
      { key: "customer paid", value: "₹0" },
    ],
  });
  s.edge("app-api", "app", "api", { label: "POST /pay" });
  s.edge("api-bank", "api", "bank", { label: "charge" });
}

function build(config: PatternConfig): SimStep[] {
  const lost = readBool(config, "lost");
  const race = readBool(config, "race");
  const s = new Scene();
  let requests = 0;
  const hit = (n = 1) => {
    requests += n;
    s.prop("api", "requests", requests, "accent");
  };

  client(s);
  s.prop("app", "Idempotency-Key", "—");
  s.infra("keys", 0, 0, {
    caption: "postgres · table",
    title: "idempotency_keys",
    icon: "key",
    props: [{ key: KEY, value: "—" }],
  });
  s.edge("api-keys", "api", "keys", { label: "key → result" });
  s.metric("card charges", "0", { tone: "success" }).metric("customer charged", "₹0");

  s.prop("app", "Idempotency-Key", KEY, "accent").prop("app", "status", "paying ₹500", "accent");
  s.mem("Idempotency-Key", KEY, "new");
  s.step({
    title: "The app makes up a key",
    narrative: "Before paying, the app creates a random **Idempotency-Key** for this one payment. Every retry of this payment will reuse it.",
    insight: "The key is the payment's name tag: it lets the server spot the same request twice.",
    code: "key",
    active: ["app"],
  });

  hit(race ? 2 : 1);
  s.step({
    title: race ? "Two copies arrive at the same moment" : "POST /pay with the key",
    narrative: race
      ? "The network is flaky and the app's retry fires right away, so **two copies** of the request, with the **same key**, reach the server at the same moment."
      : `The app sends \`POST /pay\` for ₹500 with the header \`Idempotency-Key: ${KEY}\`.`,
    insight: race ? "Two servers or threads might now try to charge the card at once." : "The key travels with the request, so the server can remember it.",
    code: "send",
    active: ["app", "api"],
    packet: { edge: "app-api", label: race ? "copy A" : `POST /pay · ${KEY}` },
    traffic: race ? [{ edge: "app-api", label: "copy B", delay: 0.05 }] : undefined,
  });

  s.prop("keys", KEY, "in progress", "warning");
  s.mem("row", `${KEY} → in progress`, "new");
  s.step({
    title: race ? "Only one can claim the key" : "Claim the key first",
    narrative: race
      ? "Both copies try to `INSERT` the key. The key is the table's **primary key**, so the database lets **only copy A** in. Copy B's insert does nothing."
      : `Before touching the card, the server inserts \`${KEY}\` with status *in progress*. It's new, so the insert succeeds.`,
    insight: "The database's unique constraint is the referee: exactly one request can own a key.",
    code: "claim",
    active: ["api", "keys"],
    packet: { edge: "api-keys", label: race ? "A: INSERT ✓" : `INSERT ${KEY} ✓`, tone: "success" },
    traffic: race ? [{ edge: "api-keys", label: "B: conflict ✗", tone: "warning", delay: 0.1 }] : undefined,
  });

  if (race) {
    s.step({
      title: "The loser backs off",
      narrative: "Copy B sees the key is already taken and still *in progress*, so it doesn't charge. It answers **409: still working, retry soon**.",
      insight: "Some APIs make the loser wait for the winner instead. Either way, it never charges.",
      code: "conflict",
      active: ["api", "app"],
      packet: { edge: "app-api", label: "B: 409 retry soon", tone: "warning", reverse: true },
    });
  }

  s.prop("bank", "charges", "1", "accent").prop("bank", "customer paid", "₹500", "accent");
  s.patchInfra("api", { load: 0.4 });
  s.metric("card charges", "1", { tone: "success" }).metric("customer charged", "₹500", { tone: "success" });
  s.step({
    title: "Charge the card once",
    narrative: "Now that it owns the key, the server asks the card network to charge **₹500**.",
    insight: "Only the request that claimed the key ever reaches this line.",
    code: "charge",
    active: ["api", "bank"],
    packet: { edge: "api-bank", label: "charge ₹500" },
  });

  s.prop("keys", KEY, "200 · paid ₹500", "success");
  s.mem("row", `${KEY} → 200 paid ₹500`, "new");
  s.step({
    title: "Save the answer under the key",
    narrative: "The server stores the response it's about to send, **200 · paid ₹500**, next to the key.",
    insight: "Saving the answer, not just the key, lets a retry get the exact same reply.",
    code: "save",
    active: ["api", "keys"],
    packet: { edge: "api-keys", label: "save 200 paid", tone: "success" },
  });

  if (lost) {
    s.prop("app", "status", "timed out?", "warning");
    s.step({
      title: "The response gets lost",
      narrative: "The reply leaves the server, but the phone drops off Wi-Fi. The app waits 10 s and sees **nothing**. Did the payment work? It can't tell.",
      insight: "A timeout means *unknown*, not *failed*. The charge may already have happened.",
      code: "lost",
      active: ["app", "api"],
      packet: { edge: "app-api", label: "200 paid ✗ lost", tone: "danger", reverse: true },
    });

    hit();
    s.step({
      title: "The app retries with the same key",
      narrative: `The app sends the payment again, **with the same key** \`${KEY}\`, not a new one.`,
      insight: "Retrying is safe only because the key says *this is the same payment*.",
      code: "retry",
      active: ["app", "api"],
      packet: { edge: "app-api", label: `retry · ${KEY}`, tone: "warning" },
    });

    s.mem("lookup", `${KEY} found: done`, "ref");
    s.step({
      title: "Key found: replay the saved answer",
      narrative: "The server looks up the key and finds it already **done**, with a saved answer. It skips the card network completely.",
      insight: "Same key → same result, however many times the request arrives.",
      code: "replay",
      active: ["api", "keys"],
      packet: { edge: "api-keys", label: "found: 200 paid", tone: "success", reverse: true },
    });
  }

  if (race) {
    hit();
    s.step({
      title: "Copy B retries and gets the saved answer",
      narrative: "A moment later copy B tries again. The key is now *done*, so it gets the **saved 200 · paid ₹500**, without a second charge.",
      insight: "Whichever request loses the race still ends with the right answer.",
      code: "replay",
      active: ["app", "api", "keys"],
      packet: { edge: "api-keys", label: "found: 200 paid", tone: "success", reverse: true },
    });
  }

  s.prop("app", "status", "paid ✓", "success");
  s.step({
    title: lost ? "Same answer, still one charge" : "Reply to the app",
    narrative: lost
      ? "The app finally gets **200 · paid ₹500**. The card network shows **one** charge: the customer paid once."
      : "The server replies **200 · paid ₹500**. The app shows *Payment successful*.",
    insight: "The customer is charged exactly once, no matter what the network did.",
    code: "reply",
    active: ["app", "api", "bank"],
    packet: { edge: "app-api", label: "200 paid ₹500", tone: "success", reverse: true },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  client(s);
  s.metric("card charges", "0", { tone: "success" }).metric("customer charged", "₹0");

  s.prop("app", "status", "paying ₹500", "accent").prop("api", "requests", "1", "accent");
  s.step({
    title: "Pay, with no key",
    narrative: "The app sends `POST /pay` for ₹500. Nothing in the request says *which* payment this is.",
    insight: "To the server, every request looks brand new.",
    code: "send",
    active: ["app", "api"],
    packet: { edge: "app-api", label: "POST /pay ₹500" },
  });

  s.prop("bank", "charges", "1", "accent").prop("bank", "customer paid", "₹500", "accent");
  s.metric("card charges", "1", { tone: "success" }).metric("customer charged", "₹500");
  s.step({
    title: "The card is charged",
    narrative: "The server charges **₹500**. So far, so good.",
    insight: "The money has moved, whatever happens next.",
    code: "charge",
    active: ["api", "bank"],
    packet: { edge: "api-bank", label: "charge ₹500" },
  });

  s.prop("app", "status", "timed out?", "warning");
  s.step({
    title: "The response times out",
    narrative: "The reply is lost on a flaky network. After 10 s the app gives up waiting and assumes it **failed**.",
    insight: "The app can't tell *never arrived* from *done, but the answer got lost*.",
    code: "lost",
    active: ["app", "api"],
    packet: { edge: "app-api", label: "200 paid ✗ lost", tone: "danger", reverse: true },
  });

  s.prop("api", "requests", "2", "warning");
  s.step({
    title: "The app retries",
    narrative: "The app sends `POST /pay ₹500` again. The server has no way to know it's the same payment, so it charges again.",
    insight: "Automatic retries are good, but only if the server can spot repeats.",
    code: "retry",
    active: ["app", "api", "bank"],
    packet: { edge: "app-api", label: "POST /pay ₹500 (retry)", tone: "warning" },
    traffic: [{ edge: "api-bank", label: "charge ₹500 again", tone: "danger", delay: 0.6 }],
  });

  s.prop("bank", "charges", "2", "danger").prop("bank", "customer paid", "₹1000", "danger");
  s.patchInfra("bank", { tone: "danger" });
  s.prop("app", "status", "charged twice ✗", "danger");
  s.metric("card charges", "2", { tone: "danger", bar: 1 }).metric("customer charged", "₹1000", { tone: "danger" });
  s.mem("support ticket", "\"You charged me twice!\"", "error");
  s.step({
    title: "Charged twice",
    narrative: "The customer bought one thing and paid **₹1000**. Now support has to refund it, and the customer trusts the shop less.",
    insight: "Without a key, a retry is a second payment.",
    code: "twice",
    active: ["bank", "app"],
  });
  return s.steps;
}

export const idempotency: PatternDefinition = {
  id: "idempotency",
  name: "Idempotency Keys",
  category: "architecture",
  tagline: "Retry as often as you like, charge only once",
  intent: "Give each operation a unique key so the server can recognise a repeat and return the first result instead of doing the work again.",
  controls: [
    { type: "toggle", key: "lost", label: "Response is lost, client retries", icon: "unplug" },
    { type: "toggle", key: "race", label: "Two retries at the same moment", icon: "zap" },
  ],
  defaultConfig: { lost: false, race: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 40], [45, 40], [82, 16], [82, 64]],
    edges: [[0, 1], [1, 2], [1, 3]],
  },
  snippets: () => import("./snippets/idempotency"),
  anti: {
    title: "Retries without a key",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Any request that **moves money**, sends a message or creates something, and might be retried.",
      "Clients retry on timeouts (mobile apps, background jobs, other services): repeats *will* happen.",
      "Message consumers: brokers deliver **at least once**, so use the message id as the key.",
    ],
    avoidWhen: [
      "Reads (`GET`) and naturally idempotent writes (`PUT /name = Asha`, `DELETE /cart/1`): doing them twice is already harmless.",
      "Keys you never expire: keep them for a day or so, or the table grows forever.",
      "Don't build the key from the request body alone: two genuine ₹500 payments would look like one.",
    ],
    related: [
      { id: "retry", note: "Retries are only safe when the operation is idempotent. Keys make it so." },
      { id: "kafkaGroups", note: "Kafka redelivers after a crash. Store each processed message id so repeats are skipped." },
      { id: "outbox", note: "The outbox gives at-least-once publishing; idempotent consumers turn that into effectively once." },
      { id: "saga", note: "Saga steps and their undo steps get retried, so each one needs to be idempotent." },
    ],
  },
  interview: {
    pitch:
      "Networks lose responses, so clients retry, and a retried payment can charge the customer twice. The client sends an **Idempotency-Key** with each operation. The server claims the key in a table with a unique constraint, does the work once, and saves the response under the key. A retry with the same key gets the saved response instead of a second charge.",
    followUps: [
      {
        level: "beginner",
        q: "What does \"idempotent\" mean?",
        a: "Doing it twice has the **same effect** as doing it once. Pressing a lift button five times still calls one lift. Setting a name to *Riya* is idempotent. Adding ₹100 is not, unless you can spot the repeat.",
      },
      {
        level: "beginner",
        q: "Why would the same payment arrive twice?",
        a: "The first request worked, but the **answer got lost** on the way back. The phone doesn't know that, so it tries again. To the server it looks like a new payment, unless both requests carry the same key.",
      },
      {
        level: "experienced",
        q: "What if two retries arrive at the same time?",
        a: "Both try to insert the key; the **unique constraint** lets only one win. The other sees *in progress* and either waits or returns 409 so the client retries later and gets the saved result.",
      },
      {
        level: "experienced",
        q: "Who generates the key, and how long do you keep it?",
        a: "The client, once per user action (a UUID), and it reuses it on every retry. Keep keys for about 24 hours, then delete them.",
      },
      {
        level: "experienced",
        q: "What if the same key comes with a different body?",
        a: "Store a hash of the request with the key and reject a mismatch with 422. It's a client bug, not a retry.",
      },
      {
        level: "senior",
        q: "What if the server crashes after charging but before saving the answer?",
        a: "The key is stuck *in progress*. Pass the same key to the payment provider too (Stripe accepts one), so on recovery you can ask it *did this charge happen?* instead of charging again.",
      },
    ],
    tradeoffs: [
      "One extra database write and read per request, in exchange for safe retries.",
      "Storage for keys and responses, which is why they expire after a day or so.",
      "The key table must live in the same database transaction as the work, or be reconciled with the provider after a crash.",
    ],
    numbers: [
      "Key: a UUID (128 bits), unique for practical purposes",
      "Keep keys ~24 h (Stripe's window)",
      "Mobile clients often retry 2–3 times with backoff",
    ],
  },
  refactor: [
    {
      title: "Send a key with every payment",
      narrative: "The app creates one random key per payment and sends it in the `Idempotency-Key` header, on every retry too.",
      insight: "Now the server can tell *a retry* from *a new payment*.",
      code: "key",
      add: ["app"],
    },
    {
      title: "Add an idempotency_keys table",
      narrative: "The server gets a table whose primary key is the idempotency key.",
      insight: "The primary key is what makes two inserts of the same key impossible.",
      code: "table",
      add: ["keys"],
      wire: ["api-keys"],
    },
    {
      title: "Claim the key before charging",
      narrative: "Insert the key first; only the request that inserted it charges the card, then saves the answer.",
      insight: "Racing requests can't both charge, because only one insert wins.",
      code: "claim",
    },
    {
      title: "Same key? Return the saved answer",
      narrative: "If the key already exists with an answer, return that answer and skip the charge.",
      insight: "Retries become free and safe.",
      code: "replay",
    },
  ],
};
