import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const QUERIES = ["one", "range", "wrapped"] as const;
type Query = (typeof QUERIES)[number];

const SQL: Record<Query, string> = {
  one: "email = 'maya@…'",
  range: "email from 'maya' to 'mo'",
  wrapped: "lower(email) = 'maya@…'",
};

function table(s: Scene) {
  s.infra("app", 0, 0, { caption: "app", title: "Login page", icon: "phone", props: [{ key: "looks for", value: "maya@mail.com" }] });
  s.infra("users", 0, 0, {
    caption: "table · 10 million rows",
    title: "users",
    icon: "database",
    status: "up",
    props: [
      { key: "order", value: "as people signed up" },
      { key: "pages", value: "100,000" },
    ],
    load: 0.1,
  });
}

function build(config: PatternConfig): SimStep[] {
  const query: Query = readString(config, "query", QUERIES, "one");
  const covering = readBool(config, "covering");
  const writes = readBool(config, "writes");
  const s = new Scene();
  table(s);
  s.infra("root", 0, 0, { caption: "index · top page", title: "Root", icon: "workflow", props: [{ key: "a – l", value: "→ page 2" }, { key: "m – z", value: "→ page 3" }] });
  s.infra("left", 0, 0, { caption: "index · page 2", title: "a – l", icon: "layers", props: [{ key: "next", value: "smaller ranges" }] });
  s.infra("right", 0, 0, { caption: "index · page 3", title: "m – z", icon: "layers", props: [{ key: "next", value: "smaller ranges" }] });
  s.infra("leaf", 0, 0, { caption: "index · last page", title: "maya – mira", icon: "partition", props: [{ key: "maya@…", value: "row 7,204,118" }] });
  s.infra("leaf2", 0, 0, { caption: "index · last page", title: "mitra – moz", icon: "partition", props: [{ key: "mo@…", value: "row 88,310" }] });
  s.edge("app-root", "app", "root", { label: "look up" });
  s.edge("root-left", "root", "left");
  s.edge("root-right", "root", "right");
  s.edge("right-leaf", "right", "leaf");
  s.edge("right-leaf2", "right", "leaf2");
  s.edge("leaf-users", "leaf", "users", { label: "row number" });

  s.metric("pages read", "—").metric("query time", "—");
  s.mem("index", "email → row number", "new");
  s.step({
    title: "An index is a sorted list with shortcuts",
    narrative: "`CREATE INDEX` copies every email, **sorts them**, and keeps the row number next to each one. On top sit small pages that say where to look next.",
    insight: "It works like the index of a book: find the word in a sorted list, then jump to the right page.",
    code: "create",
    active: ["root", "left", "right", "leaf", "leaf2"],
  });

  if (query === "wrapped") {
    s.edge("app-users", "app", "users", { label: "read every row" });
    s.prop("app", "asks", SQL.wrapped, "warning");
    s.step({
      title: "The query changes the email first",
      narrative: "This query says `lower(email) = 'maya@…'`. The index is sorted by `email`, not by `lower(email)`. The database can't use it.",
      insight: "An index only helps for exactly what it stores. Change the column in the query, and the order means nothing.",
      code: "wrapped",
      active: ["app", "root"],
    });
    s.patchInfra("users", { status: "busy", load: 1 });
    s.metric("pages read", "100,000", { tone: "danger", bar: 1 }).metric("query time", "2 s", { tone: "danger", bar: 1 });
    s.step({
      title: "So it reads the whole table",
      narrative: "The database reads all **100,000 pages**, changes each email to lower case, and compares. The index sits there unused.",
      insight: "`EXPLAIN` tells you. If it says *Seq Scan* on a big table, your index isn't being used.",
      code: "scan",
      active: ["app", "users"],
      packet: { edge: "app-users", label: "read all", tone: "danger" },
      traffic: [0.2, 0.4, 0.6].map((delay) => ({ edge: "app-users", label: "page", tone: "danger" as const, delay })),
    });
    s.unedge("app-users");
    s.patchInfra("users", { status: "up", load: 0.1 });
    s.prop("root", "sorted by", "lower(email)", "success");
    s.prop("app", "asks", SQL.wrapped, "success");
    s.mem("index", "lower(email) → row number", "new");
    s.step({
      title: "Fix: index what you search for",
      narrative: "Create the index on `lower(email)`. Now the index is sorted by the same thing the query asks for.",
      insight: "You can also save emails in lower case from the start. Then a plain index is enough.",
      code: "fix",
      active: ["app", "root"],
    });
  }

  s.prop("app", "asks", SQL[query], "accent");
  s.metric("pages read", "1", { tone: "success", bar: 0.02 }).metric("query time", "—");
  s.step({
    title: "Start at the root",
    narrative: "The database reads **one page**. The letter *m* belongs to `m – z`, so the other half is ruled out at once.",
    insight: "One look removes half of our picture. In a real index a page has hundreds of choices, so one look removes more than 99%.",
    code: "root",
    active: ["app", "root"],
    packet: { edge: "app-root", label: "maya@…" },
    traffic: [{ edge: "root-right", label: "m → this way", delay: 0.6 }],
  });

  s.metric("pages read", "3", { tone: "success", bar: 0.03 });
  s.step({
    title: "Two more pages and we're there",
    narrative: "The middle page points to the last page, `maya – mira`. There is the email, with its row number: **7,204,118**.",
    insight: "For 10 million rows you need about **3 index pages**. For a billion rows, about 4.",
    code: "leaf",
    active: ["right", "leaf"],
    packet: { edge: "right-leaf", label: "maya@…" },
  });

  if (query === "range") {
    s.edge("leaf-leaf2", "leaf", "leaf2", { label: "next page" });
    s.metric("pages read", "4", { tone: "success", bar: 0.04 });
    s.step({
      title: "For a range, keep walking",
      narrative: "We want every email from *maya* to *mo*. The list is sorted, so the database just reads on into the **next page** until it passes *mo*.",
      insight: "This is why B-tree indexes also make `BETWEEN`, `<`, `>` and `ORDER BY` fast. A hash index can't do that.",
      code: "range",
      active: ["leaf", "leaf2"],
      packet: { edge: "leaf-leaf2", label: "keep reading" },
    });
  }

  if (covering) {
    s.prop("leaf", "also has", "name", "success");
    s.metric("query time", "0.1 ms", { tone: "success", bar: 0.02 });
    s.mem("table trips", "0", "new");
    s.step({
      title: "The answer is already in the index",
      narrative: "The query only needs the **name**, and we stored the name in the index too. The database answers without opening the table.",
      insight: "This is a **covering index**. It's the fastest kind of read, but the index gets bigger.",
      code: "cover",
      active: ["app", "root", "leaf"],
      packet: { edge: "app-root", label: "Maya", tone: "success", reverse: true },
    });
  } else {
    const pages = query === "range" ? "a few" : "4";
    s.metric("pages read", pages, { tone: "success", bar: 0.04 }).metric("query time", "0.3 ms", { tone: "success", bar: 0.02 });
    s.prop("users", query === "range" ? "rows read" : "row read", query === "range" ? "only the matches" : "7,204,118", "success");
    s.step({
      title: "Jump straight to the row",
      narrative: `The database opens only the table page${query === "range" ? "s with those rows" : " with that row"}. **${query === "range" ? "A few" : "4"} pages** instead of 100,000.`,
      insight: "The table can grow ten times bigger, and this lookup takes about the same time.",
      code: "fetch",
      active: ["leaf", "users"],
      packet: { edge: "leaf-users", label: "7,204,118" },
    });
  }

  if (writes) {
    s.edge("app-users-w", "app", "users", { label: "INSERT" });
    s.metric("writes per new user", "6", { tone: "warning", bar: 0.9 });
    s.mem("indexes on users", "5", "error");
    s.step({
      title: "Every index makes writing slower",
      narrative: "A new user signs up. The row goes into the table **and** into every index. With 5 indexes, one `INSERT` becomes 6 writes.",
      insight: "Indexes trade slower writes and more disk for faster reads. Drop the ones nobody uses.",
      code: "insert",
      active: ["app", "users", "leaf"],
      packet: { edge: "app-users-w", label: "new row", tone: "warning" },
      traffic: [{ edge: "app-root", label: "new email", tone: "warning", delay: 0.3 }, { edge: "right-leaf", label: "put in order", tone: "warning", delay: 0.8 }],
    });
  }

  s.mem("rule", "index what you search, join and sort by", "ref");
  s.step({
    title: "Pick indexes from real queries",
    narrative: "Look at the slow queries first. Index the columns in their `WHERE`, `JOIN` and `ORDER BY`. Then run `EXPLAIN` to check that the index is really used.",
    insight: "An index on a column with few different values, like *active: yes / no*, usually doesn't help much.",
    code: "explain",
    active: ["app", "root"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  table(s);
  s.edge("app-users-x", "app", "users", { variant: "chaos", label: "read every row" });
  s.metric("pages read", "—").metric("query time", "—");
  s.step({
    title: "Rows sit in no useful order",
    narrative: "New users are added wherever there is room. Nothing tells the database where `maya@mail.com` is.",
    insight: "It's like a phone book that isn't sorted by name.",
    code: "table",
    active: ["app", "users"],
  });
  s.prop("app", "asks", SQL.one, "accent");
  s.patchInfra("users", { status: "busy", load: 0.7 });
  s.metric("pages read", "100,000", { tone: "danger", bar: 1 }).metric("query time", "2 s", { tone: "danger", bar: 0.8 });
  s.step({
    title: "So it checks every row",
    narrative: "To find one person, the database reads **all 10 million rows**. This is called a *full table scan*.",
    insight: "Even after it finds Maya it can't stop, because another row might match too.",
    code: "scan",
    active: ["app", "users"],
    packet: { edge: "app-users-x", label: "read all", tone: "danger" },
    traffic: [0.2, 0.4, 0.6].map((delay) => ({ edge: "app-users-x", label: "page", tone: "danger" as const, delay })),
  });
  s.patchInfra("users", { load: 1 });
  s.prop("users", "scans at once", "50", "danger");
  s.metric("query time", "40 s", { tone: "danger", bar: 1 });
  s.step({
    title: "50 people log in together",
    narrative: "Now 50 scans fight for the same disk. Each one takes longer, and logins start to **time out**.",
    insight: "It worked fine in testing, because the test table had 100 rows.",
    code: "crowd",
    active: ["app", "users"],
    packet: { edge: "app-users-x", label: "login", tone: "danger" },
    traffic: [0.15, 0.3, 0.45, 0.6].map((delay) => ({ edge: "app-users-x", label: "login", tone: "danger" as const, delay })),
  });
  s.prop("users", "order", "20 million rows now", "danger");
  s.metric("query time", "80 s", { tone: "danger", bar: 1 });
  s.step({
    title: "Twice the users, twice as slow",
    narrative: "The app grows to 20 million users, and every lookup takes **twice as long**.",
    insight: "A scan gets slower with every new row. A bigger machine only delays the problem.",
    code: "grow",
    active: ["users"],
  });
  return s.steps;
}

export const dbIndexes: PatternDefinition = {
  id: "dbIndexes",
  name: "Database Indexes",
  category: "databases",
  tagline: "Find one row in 10 million without reading them all",
  intent: "Keep a sorted copy of a column with shortcuts on top, so the database can jump to a row instead of reading the whole table.",
  controls: [
    {
      type: "select",
      key: "query",
      label: "Look for",
      options: [
        { value: "one", label: "One email", icon: "mail" },
        { value: "range", label: "A range", icon: "partition" },
        { value: "wrapped", label: "lower(email)", icon: "code" },
      ],
    },
    { type: "toggle", key: "covering", label: "Name in the index", icon: "zap" },
    { type: "toggle", key: "writes", label: "Add a new user", icon: "userPlus" },
  ],
  defaultConfig: { query: "one", covering: false, writes: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 50], [28, 50], [50, 22], [50, 78], [72, 58], [72, 92], [93, 58]],
    edges: [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5], [4, 6]],
  },
  snippets: () => import("./snippets/dbIndexes"),
  anti: { title: "Read every row, every time", build: buildAnti },
  guide: {
    useWhen: [
      "The table is big and a query needs only a few rows from it.",
      "The same column shows up again and again in `WHERE`, `JOIN` or `ORDER BY`.",
      "A value must be unique, like an email. A unique index is also how the database enforces that.",
    ],
    avoidWhen: [
      "The table is small. Reading a few pages is already instant.",
      "The table is written all the time and rarely read, like a raw event log.",
      "Most rows match the query. Then reading the whole table is faster than jumping around.",
    ],
    related: [
      { id: "sqlVsNoSql", note: "Both kinds of database need indexes. In many NoSQL stores you must plan them before you save data." },
      { id: "sharding", note: "Try indexes first. Shard only when one machine can't hold the data or take the writes." },
      { id: "cacheAside", note: "A cache keeps finished answers; an index makes finding the answer fast." },
      { id: "dbReplication", note: "Read replicas share out many fast queries. They don't make one slow query fast." },
    ],
  },
  interview: {
    pitch:
      "An index is a **sorted copy of a column** that also stores where each row is. Most databases use a **B-tree**: a few levels of pages, each pointing to a smaller range. So finding one user in 10 million takes about 4 page reads, not 100,000. The cost is slower writes and more disk, so I index only what real queries search, join or sort by, and I check with `EXPLAIN`.",
    followUps: [
      {
        level: "beginner",
        q: "Why not add an index to every column?",
        a: "Every `INSERT` must update every index, so writing gets slower. Indexes also take disk space and memory. Add one when a real query needs it.",
      },
      {
        level: "beginner",
        q: "Does the primary key need an index?",
        a: "It already has one. The database creates it for you, because it must check that each id is unique. **Foreign keys** are different: PostgreSQL doesn't index them for you, and forgetting that is a common mistake.",
      },
      {
        level: "experienced",
        q: "You have an index on `(city, age)`. Which queries can use it?",
        a: "It's sorted by city first, then by age inside each city. So `city = 'Pune'` works, and `city = 'Pune' AND age > 30` works very well. `age > 30` alone mostly can't use it, like finding a first name in a book sorted by last name.",
      },
      {
        level: "experienced",
        q: "The index exists, but the query is still slow. Why?",
        a: "Run `EXPLAIN ANALYZE`. Common reasons: the query changes the column (`lower(email)`), a search starts with a wildcard (`LIKE '%maya'`), the types don't match, too many rows match, or the table's statistics are old.",
      },
      {
        level: "experienced",
        q: "What is a covering index?",
        a: "An index that has every column the query needs, so the database never opens the table. In PostgreSQL: `CREATE INDEX … ON users (email) INCLUDE (name)`. Great for a few very hot queries, but it makes the index bigger.",
      },
      {
        level: "senior",
        q: "How do you add an index to a huge live table?",
        a: "A plain `CREATE INDEX` blocks writes until it's done. In PostgreSQL I'd use `CREATE INDEX CONCURRENTLY`. It takes longer, but writes keep working. I'd run it at a quiet time, watch the disk and the replicas, and check that the finished index is valid, because a failed build leaves a broken one behind.",
      },
      {
        level: "senior",
        q: "Why do random ids (UUID v4) hurt a B-tree?",
        a: "New rows land on random pages all over the index, so many pages must be in memory and pages split often. Ids that grow with time, like **UUID v7**, always land at the end. That matters even more in MySQL, where the table itself is stored in primary-key order.",
      },
      {
        level: "senior",
        q: "B-tree or LSM tree?",
        a: "A **B-tree** changes pages in place: quick, steady reads, and it's what PostgreSQL and MySQL use. An **LSM tree** (Cassandra, RocksDB) collects writes in memory and saves them as sorted files: very fast writes, but a read may check several files, and files must be merged in the background.",
      },
    ],
    tradeoffs: [
      "Reads get much faster, but every write also has to update the index.",
      "An index on several columns helps one kind of query a lot, but only if the column order fits.",
      "A covering index skips the table, at the cost of a bigger index.",
    ],
    numbers: [
      "10 million rows: about 3 index pages + 1 table page, instead of ~100,000",
      "A page is 8 KB in PostgreSQL and 16 KB in MySQL",
      "Each page points to hundreds of others, so each new level holds hundreds of times more rows",
    ],
  },
  refactor: [
    {
      title: "Sort a copy of the emails",
      narrative: "Create an index on `email`. The last pages hold every email in order, each with its row number.",
      insight: "Sorted data can be searched by jumping, not by reading everything.",
      code: "create",
      cut: ["app-users-x"],
      add: ["leaf", "leaf2"],
      wire: ["leaf-users"],
    },
    {
      title: "Put shortcuts on top",
      narrative: "Middle pages say which last page to open, and one root page says which middle page to open.",
      insight: "Each level cuts the search down to a tiny part. Three levels are enough for millions of rows.",
      code: "root",
      add: ["root", "left", "right"],
      wire: ["root-left", "root-right", "right-leaf", "right-leaf2"],
    },
    {
      title: "Ask the index first",
      narrative: "The database now starts at the root, walks down to the email, and opens just one table page.",
      insight: "You don't change the query. The database picks the index by itself. Check it with `EXPLAIN`.",
      code: "fetch",
      add: ["app", "users"],
      wire: ["app-root"],
    },
  ],
};
