import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const KINDS = ["sql", "document"] as const;
type Kind = (typeof KINDS)[number];

const shop = (s: Scene) =>
  s.infra("app", 0, 0, { caption: "app", title: "Shop", icon: "cart", props: [{ key: "order 91", value: "Maya · 2 mugs" }] });

function build(config: PatternConfig): SimStep[] {
  const kind: Kind = readString(config, "kind", KINDS, "sql");
  return kind === "sql" ? buildSql(config) : buildDocument(config);
}

function buildSql(config: PatternConfig): SimStep[] {
  const report = readBool(config, "report");
  const crash = readBool(config, "crash");
  const s = new Scene();
  shop(s);
  s.infra("customers", 0, 0, { caption: "table", title: "customers", icon: "users", props: [{ key: "7", value: "Maya, Pune" }] });
  s.infra("orders", 0, 0, { caption: "table", title: "orders", icon: "database", props: [{ key: "91", value: "—" }] });
  s.infra("items", 0, 0, { caption: "table", title: "order_items", icon: "boxes", props: [{ key: "91", value: "—" }] });
  s.infra("stock", 0, 0, { caption: "table", title: "products", icon: "package", props: [{ key: "mug", value: "10 left" }] });
  s.group("sql", { title: "SQL database", members: ["customers", "orders", "items", "stock"], icon: "database" });
  s.edge("app-customers", "app", "customers");
  s.edge("app-orders", "app", "orders");
  s.edge("app-items", "app", "items");
  s.edge("app-stock", "app", "stock");
  s.metric("copies of Maya's city", "1", { tone: "success" }).metric("tables per order", "4");
  s.step({
    title: "SQL: every fact has one home",
    narrative: "The data is split into tables. Maya's city is stored **once**, in `customers`. An order only keeps her id, 7.",
    insight: "If Maya moves, one row changes, and every order shows the new city. Nothing can disagree.",
    code: "model",
    active: ["customers", "orders", "items", "stock"],
  });

  if (crash) {
    s.prop("orders", "91", "saved…", "warning").prop("items", "91", "2 × mug", "warning");
    s.patchInfra("app", { status: "down" });
    s.mem("transaction", "open, not finished", "error");
    s.step({
      title: "The app crashes halfway",
      narrative: "The order row is written, but the stock isn't lowered yet. Then the app **dies**.",
      insight: "Without protection we'd have an order in the books and mugs that were never taken out.",
      code: "tx",
      active: ["app", "orders", "items"],
      packet: { edge: "app-orders", label: "INSERT", tone: "warning" },
    });
    s.prop("orders", "91", "—").prop("items", "91", "—");
    s.patchInfra("app", { status: "up" });
    s.mem("transaction", "rolled back", "new");
    s.step({
      title: "The database undoes all of it",
      narrative: "The transaction never said `COMMIT`. So the database **throws away** the half-done work, and the shop can simply try again.",
      insight: "All or nothing. This is the *A* (atomic) in ACID.",
      code: "tx",
      active: ["orders", "items", "stock"],
    });
  }

  s.prop("orders", "91", "customer 7", "success").prop("items", "91", "2 × mug", "success").prop("stock", "mug", "8 left", "success");
  s.mem("transaction", "BEGIN … COMMIT", "new");
  s.step({
    title: "Save it all in one transaction",
    narrative: "Placing the order touches three tables: add the order, add its items, lower the stock. A **transaction** makes them one single step.",
    insight: "Either all three happen or none. That's hard to build by hand, and SQL gives it to you.",
    code: "tx",
    active: ["app", "orders", "items", "stock"],
    packet: { edge: "app-orders", label: "INSERT order", tone: "success" },
    traffic: [
      { edge: "app-items", label: "INSERT items", tone: "success", delay: 0.2 },
      { edge: "app-stock", label: "10 → 8", tone: "success", delay: 0.4 },
    ],
  });

  s.mem("JOIN", "orders + customers + items", "ref");
  s.step({
    title: "Read it back with a JOIN",
    narrative: "The order page needs the name, the city and the items. One query with `JOIN` puts the tables back together.",
    insight: "Joins are flexible, but they do more work than reading one ready-made document.",
    code: "read",
    active: ["app", "customers", "orders", "items"],
    packet: { edge: "app-orders", label: "order 91", reverse: true },
    traffic: [
      { edge: "app-customers", label: "Maya, Pune", reverse: true, delay: 0.2 },
      { edge: "app-items", label: "2 × mug", reverse: true, delay: 0.4 },
    ],
  });

  if (report) {
    s.metric("new question", "1 query", { tone: "success", bar: 0.05 });
    s.step({
      title: "The boss asks something new",
      narrative: "\"How many mugs did we sell in Pune?\" Nobody planned for that. It's still **one query**: join three tables, filter, add up.",
      insight: "This is the big strength of SQL. You can ask questions you didn't think of on day one.",
      code: "report",
      active: ["customers", "orders", "items"],
      packet: { edge: "app-items", label: "SUM(mugs)" },
      traffic: [{ edge: "app-items", label: "2 mugs ✓", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  s.infra("carts", 0, 0, { caption: "key-value store", title: "Carts", icon: "zap", status: "up", props: [{ key: "cart:7", value: "2 mugs, 30 days" }] });
  s.edge("app-carts", "app", "carts", { label: "by user id" });
  s.metric("cart reads", "20,000 / s", { tone: "success", bar: 0.6 });
  s.step({
    title: "Use NoSQL where it fits",
    narrative: "Shopping carts change all the time and are only ever read by user id. They move to a **key-value store**, and orders stay in SQL.",
    insight: "It's not a war. Many systems keep money and orders in SQL, and use NoSQL for one busy, simple job.",
    code: "both",
    active: ["app", "carts"],
    packet: { edge: "app-carts", label: "GET cart:7", tone: "success" },
  });

  s.mem("start with", "SQL, unless you know why not", "ref");
  s.step({
    title: "A good default",
    narrative: "Start with SQL. Move a piece to NoSQL when you can name the reason: too many writes for one machine, or data that's always read as **one whole thing**.",
    insight: "In an interview, say *how the data is read and written* first. The database choice follows from that.",
    code: "pick",
    active: ["app", "customers", "orders", "items", "stock", "carts"],
  });
  return s.steps;
}

function buildDocument(config: PatternConfig): SimStep[] {
  const report = readBool(config, "report");
  const crash = readBool(config, "crash");
  const s = new Scene();
  shop(s);
  s.infra("router", 0, 0, { caption: "part of the database", title: "Router", icon: "split", status: "up", props: [{ key: "finds by", value: "customer id" }] });
  for (const [id, who, value] of [["d0", "3", "Ravi's orders"], ["d1", "7", "—"], ["d2", "8", "Sara's orders"]] as const) {
    s.infra(id, 0, 0, { caption: "machine", title: `orders-${id.slice(1)}`, icon: "json", status: "up", props: [{ key: `customer ${who}`, value }], load: 0.2 });
  }
  s.group("nosql", { title: "Document database", members: ["router", "d0", "d1", "d2"], icon: "json" });
  s.edge("app-router", "app", "router", { label: "order 91" });
  for (const id of ["d0", "d1", "d2"]) s.edge(`router-${id}`, "router", id);
  s.metric("copies of Maya's city", "1 per order", { tone: "warning" }).metric("reads per order", "1", { tone: "success" });
  s.step({
    title: "Document: keep the whole order together",
    narrative: "Order 91 is **one document**. It holds the items, and also a copy of Maya's name and city. There are no other tables to look at.",
    insight: "Data that is read together is stored together. That's the main idea of a document database.",
    code: "doc",
    active: ["app", "router"],
  });

  s.prop("d1", "customer 7", "order 91", "success");
  s.mem("order 91", "{ name, city, items }", "new");
  s.step({
    title: "One write saves everything",
    narrative: "The router looks at the customer id, 7, and sends the document to **one machine**. The whole order is saved in one go.",
    insight: "A change to one document is all or nothing, so an order is never half saved.",
    code: "docSave",
    active: ["app", "router", "d1"],
    packet: { edge: "app-router", label: "save order 91", tone: "success" },
    traffic: [{ edge: "router-d1", label: "order 91", tone: "success", delay: 0.6 }],
  });

  if (crash) {
    s.prop("app", "mug stock", "still 10!", "danger");
    s.patchInfra("app", { status: "down" });
    s.mem("stock", "10, but should be 8", "error");
    s.step({
      title: "The app crashes before the stock",
      narrative: "The stock lives in a **different** document. The app dies after saving the order, so the stock is never lowered.",
      insight: "One document is safe on its own. Two documents are two separate steps.",
      code: "docSave",
      active: ["app", "d1"],
    });
    s.patchInfra("app", { status: "up" });
    s.prop("app", "mug stock", "8", "success");
    s.mem("stock", "8, saved together", "new");
    s.step({
      title: "Ask for a transaction, or repair it",
      narrative: "Many document databases can do a transaction over several documents, but it's slower. Or a small job compares orders and stock, and fixes the gaps.",
      insight: "If most of your writes need this, that's a sign that SQL fits better.",
      code: "docSave",
      active: ["app", "router", "d1"],
      packet: { edge: "app-router", label: "order + stock", tone: "success" },
    });
  }

  s.metric("read time", "2 ms", { tone: "success", bar: 0.05 });
  s.step({
    title: "One read brings it all back",
    narrative: "The order page asks for order 91 of customer 7. One machine answers with the whole document. **No join** is needed.",
    insight: "Very fast and very predictable, as long as you search by the key you planned for.",
    code: "copy",
    active: ["app", "router", "d1"],
    packet: { edge: "router-d1", label: "order 91", tone: "success", reverse: true },
    traffic: [{ edge: "app-router", label: "order 91", tone: "success", reverse: true, delay: 0.6 }],
  });

  if (report) {
    for (const id of ["d0", "d1", "d2"]) s.patchInfra(id, { status: "busy", load: 1 });
    s.metric("new question", "every document", { tone: "danger", bar: 1 });
    s.step({
      title: "The boss asks something new",
      narrative: "\"How many mugs did we sell in Pune?\" The data is grouped by customer, not by product. So **every machine** reads **every order**.",
      insight: "NoSQL is fast for the questions you planned. New questions are slow, or need a second copy of the data.",
      code: "report",
      active: ["router", "d0", "d1", "d2"],
      packet: { edge: "router-d0", label: "read all", tone: "danger" },
      traffic: [{ edge: "router-d1", label: "read all", tone: "danger", delay: 0.1 }, { edge: "router-d2", label: "read all", tone: "danger", delay: 0.2 }],
    });
    for (const id of ["d0", "d1", "d2"]) s.patchInfra(id, { status: "up", load: 0.2 });
  }

  s.mem("Maya moves", "old orders keep the old city", "value");
  s.step({
    title: "Copies can go out of date",
    narrative: "Maya moves to Delhi. Her old orders still say *Pune*, because each one has its **own copy**. For a past order, that's even what we want.",
    insight: "Ask for each copied fact: is it fine if it stays old? A shipping address, yes. A bank balance, never.",
    code: "copy",
    active: ["d1"],
  });

  for (const id of ["d0", "d1", "d2"]) s.patchInfra(id, { load: 0.5 });
  s.metric("orders", "50,000 / s", { tone: "success", bar: 0.8 });
  s.step({
    title: "Growing means adding machines",
    narrative: "Every order belongs to one customer, so orders spread over machines by themselves. More traffic? **Add a machine.**",
    insight: "SQL databases can be split like this too, but then you do more of the work yourself.",
    code: "pick",
    active: ["router", "d0", "d1", "d2"],
    packet: { edge: "router-d0", label: "Ravi" },
    traffic: [{ edge: "router-d1", label: "Maya", delay: 0.15 }, { edge: "router-d2", label: "Sara", delay: 0.3 }],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  shop(s);
  s.infra("store", 0, 0, {
    caption: "document database",
    title: "Everything",
    icon: "json",
    status: "up",
    props: [{ key: "picked because", value: "\"it scales\"" }],
    load: 0.1,
  });
  s.edge("app-store", "app", "store", { variant: "chaos", label: "all data" });
  s.metric("orders per day", "200", { tone: "success", bar: 0.01 });
  s.step({
    title: "Pick the popular one",
    narrative: "The team has 200 orders a day. They choose a document database because a huge company uses it.",
    insight: "One normal SQL server handles thousands of orders **per second**. They solved a problem they don't have.",
    code: "hype",
    active: ["app", "store"],
  });

  s.prop("store", "Maya's city", "Pune ×40, Delhi ×2", "danger");
  s.mem("Maya's city", "Pune or Delhi?", "error");
  s.step({
    title: "Which city is right?",
    narrative: "Customer details are copied into orders, invoices and reviews. Maya moves, and the update misses some of the copies.",
    insight: "Copies are fine when you plan for them. Here nobody knows which copy is the true one.",
    code: "stale",
    active: ["store"],
    packet: { edge: "app-store", label: "city = Delhi", tone: "danger" },
  });

  s.patchInfra("store", { status: "busy", load: 1 });
  s.metric("sales report", "3 hours", { tone: "danger", bar: 1 });
  s.step({
    title: "The sales report is a nightmare",
    narrative: "\"Mugs sold in Pune\" needs data from three kinds of documents. The app loads **all of them** and joins them in its own code.",
    insight: "The team is now writing a slow version of `JOIN` by hand.",
    code: "loop",
    active: ["app", "store"],
    packet: { edge: "app-store", label: "all orders", tone: "danger", reverse: true },
    traffic: [{ edge: "app-store", label: "all products", tone: "danger", reverse: true, delay: 0.25 }, { edge: "app-store", label: "all customers", tone: "danger", reverse: true, delay: 0.5 }],
  });

  s.patchInfra("store", { status: "up", load: 0.2 });
  s.prop("store", "mugs", "sold 12 of 10", "danger");
  s.mem("mugs", "12 sold, 10 in stock", "error");
  s.step({
    title: "More mugs sold than we have",
    narrative: "Two people buy the last mugs at once. Both orders are saved, because the order and the stock are **separate writes**.",
    insight: "Money and stock need rules that can't be skipped. In SQL, a rule like `stock >= 0` inside a transaction stops the second order.",
    code: "oversell",
    active: ["app", "store"],
    packet: { edge: "app-store", label: "order A", tone: "danger" },
    traffic: [{ edge: "app-store", label: "order B", tone: "danger", delay: 0.15 }],
  });
  return s.steps;
}

export const sqlVsNoSql: PatternDefinition = {
  id: "sqlVsNoSql",
  name: "SQL vs NoSQL",
  category: "databases",
  tagline: "Split data into tables, or keep it together?",
  intent: "See how one order is saved, read and searched in a SQL database and in a document database, so you can pick by how the data is used and not by fashion.",
  controls: [
    {
      type: "select",
      key: "kind",
      label: "Database",
      options: [
        { value: "sql", label: "SQL (tables)", icon: "database" },
        { value: "document", label: "NoSQL (documents)", icon: "json" },
      ],
    },
    { type: "toggle", key: "crash", label: "Crash halfway", icon: "power" },
    { type: "toggle", key: "report", label: "Ask a new question", icon: "chart" },
  ],
  defaultConfig: { kind: "sql", crash: false, report: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 50], [54, 12], [54, 37], [54, 63], [54, 88], [90, 50]],
    edges: [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5]],
  },
  snippets: () => import("./snippets/sqlVsNoSql"),
  anti: { title: "Pick the popular database and hope", build: buildAnti },
  guide: {
    useWhen: [
      "**SQL**: money, orders, bookings, stock. Anything where several changes must happen together.",
      "**SQL**: you don't know all the questions yet. Reports and new features will need new queries.",
      "**NoSQL**: you always read by one key, and there are more writes than one machine can take.",
      "**NoSQL**: each item is one whole thing with its own shape, like a cart, a profile or a sensor reading.",
    ],
    avoidWhen: [
      "Don't pick NoSQL only because \"it scales\". One good SQL server goes a very long way.",
      "Don't pick NoSQL to skip planning. You must know your queries *before* you design the keys.",
      "Don't run five kinds of database in a small team. Each one needs backups, updates and someone who knows it.",
    ],
    related: [
      { id: "dbIndexes", note: "Before you blame SQL for being slow, check that the query has an index." },
      { id: "sharding", note: "Many NoSQL databases shard by key for you. With SQL you usually set it up yourself." },
      { id: "capTheorem", note: "Some NoSQL stores answer during a network split, even if the answer may be old." },
      { id: "cqrs", note: "CQRS can use both: SQL for the writes, and a NoSQL copy shaped for fast reads." },
    ],
  },
  interview: {
    pitch:
      "I start with **how the data is used**. **SQL** keeps each fact once, in tables, with joins and transactions, so it fits orders, money and questions we haven't thought of yet. **NoSQL** keeps data that is read together in one place and spreads it over many machines by key, so it fits huge, simple reads and writes. My default is SQL. I move one piece to NoSQL when I can name the reason.",
    followUps: [
      {
        level: "beginner",
        q: "What kinds of NoSQL databases are there?",
        a: "Four main kinds. **Key-value** (Redis, DynamoDB): a big dictionary. **Document** (MongoDB): whole JSON objects. **Wide-column** (Cassandra): huge amounts of rows, grouped by a key. **Graph** (Neo4j): things and the links between them, like friends of friends.",
      },
      {
        level: "beginner",
        q: "Does NoSQL mean there's no schema?",
        a: "The database may not check the shape, but your **code** still expects one. If old documents have no `phone` field, every reader must handle that. The schema moved from the database into the code.",
      },
      {
        level: "experienced",
        q: "Is it true that NoSQL has no transactions?",
        a: "Not any more. MongoDB and DynamoDB both have transactions over several items. They cost more and have limits, though. The usual design still tries to keep things that change together in **one document**.",
      },
      {
        level: "experienced",
        q: "Put it inside the document, or link to it?",
        a: "**Inside** when it's read together, small, and has a limit, like the items of an order. **Link** when it's shared or can grow without end, like the comments on a popular post. MongoDB also has a hard limit of 16 MB per document.",
      },
      {
        level: "experienced",
        q: "Can SQL store JSON too?",
        a: "Yes. PostgreSQL has `JSONB`, and you can index it. It's a good middle way: normal columns for the important fields, and one JSON column for the parts that are different for each product.",
      },
      {
        level: "senior",
        q: "SQL is at its limit. What do you do before moving to NoSQL?",
        a: "First the cheap steps: fix slow queries and indexes, add a cache, add read replicas, move old data out, and get a bigger machine. If **writes** are still the limit, shard the biggest table, or move just that one table to a NoSQL store. Moving everything is almost never needed.",
      },
      {
        level: "senior",
        q: "How do you move a live table from SQL to NoSQL?",
        a: "Step by step. Send every change to both, best from the database's own log (**CDC**), so none gets lost. Copy the old rows. Compare both sides until they match. Then move reads over a few percent at a time, and move writes last. Keep a way back until you're sure.",
      },
      {
        level: "senior",
        q: "How do you design keys for something like DynamoDB?",
        a: "List every query first, with how often it runs. Pick a **partition key** that spreads the load, such as customer id, and a **sort key** for order inside it, such as the date. For a second way to search, add a second index, which is another copy to pay for. Watch out for one key that gets most of the traffic.",
      },
    ],
    tradeoffs: [
      "SQL: easy to ask new questions, but harder to spread writes over many machines.",
      "NoSQL: easy to add machines, but you pay with copied data and planned-ahead queries.",
      "One fact in one place is always right; a copy next to the data is faster to read.",
    ],
    numbers: [
      "One good SQL server: thousands of writes and tens of thousands of simple reads per second",
      "MongoDB: at most 16 MB per document. DynamoDB: at most 400 KB per item",
    ],
  },
  refactor: [
    {
      title: "Give every fact one home",
      narrative: "Split the pile into tables: customers, orders, items and products. Maya's city now lives in exactly one row.",
      insight: "Write down the facts and the questions first. The tables follow from them.",
      code: "model",
      cut: ["store"],
      add: ["customers", "orders", "items", "stock"],
      wire: ["app-customers"],
    },
    {
      title: "Save an order in one transaction",
      narrative: "The order, its items and the stock change together. If the stock would go below zero, nothing is saved.",
      insight: "The database guards the rule, so no part of the app can forget it.",
      code: "tx",
      add: ["sql"],
      wire: ["app-orders", "app-items", "app-stock"],
    },
    {
      title: "Move one busy, simple job out",
      narrative: "Carts are read by user id, thousands of times a second. They go to a key-value store.",
      insight: "Now NoSQL is there for a reason you can say in one sentence.",
      code: "both",
      add: ["app", "carts"],
      wire: ["app-carts"],
    },
  ],
};
