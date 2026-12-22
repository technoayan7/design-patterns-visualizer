import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const LOOKS = ["before", "after"] as const;
type Look = (typeof LOOKS)[number];

function build(config: PatternConfig): SimStep[] {
  const look: Look = readString(config, "look", LOOKS, "before");
  const s = new Scene();

  s.uml("member", 0, 0, {
    title: "Member",
    stereotype: "client",
    icon: "phone",
    note: "borrows and returns",
    props: [{ key: "wants", value: "—" }],
    methods: ["ask()"],
  });
  s.uml("librarian", 0, 0, {
    title: "Librarian",
    stereotype: "class",
    icon: "key",
    note: "commands: lend / take back",
    props: [{ key: "last job", value: "—" }],
    methods: ["lend()", "takeBack()"],
  });
  s.uml("catalog", 0, 0, {
    title: "Catalog",
    stereotype: "class",
    icon: "database",
    note: "write side",
    props: [
      { key: "Harry Potter", value: "on shelf" },
      { key: "Matilda", value: "lent" },
    ],
    methods: ["update()"],
  });
  s.uml("board", 0, 0, {
    title: "NoticeBoard",
    stereotype: "class",
    icon: "dashboard",
    note: "read side",
    props: [{ key: "available", value: "Harry Potter" }],
    methods: ["refresh()", "show()"],
  });
  s.uml("reader", 0, 0, {
    title: "Reader",
    stereotype: "client",
    icon: "globe",
    note: "only looks at the board",
    props: [{ key: "sees", value: "—" }],
    methods: ["look()"],
  });
  s.edge("member-librarian", "member", "librarian", { label: "lend / return" });
  s.edge("librarian-catalog", "librarian", "catalog", { label: "update" });
  s.edge("catalog-board", "catalog", "board", { label: "copy, a moment later" });
  s.edge("reader-board", "reader", "board", { label: "look" });

  s.mem("board", "[Harry Potter]");
  s.step({
    title: "Two separate places",
    narrative: "The `Catalog` is the librarian's own record. The `NoticeBoard` is a simple list of *available books*, made for readers.",
    insight: "One place is built for changing things, the other for looking things up quickly.",
    code: "init",
    active: ["catalog", "board"],
    packet: { edge: "catalog-board", label: "copy" },
    calls: { board: "refresh()" },
  });

  s.prop("member", "wants", "borrow Harry Potter", "accent");
  s.prop("librarian", "last job", "lend Harry Potter", "accent");
  s.step({
    title: "Command: lend Harry Potter",
    narrative: "A member asks to borrow *Harry Potter*. Only the `Librarian` is allowed to change anything.",
    insight: "All changes go through one door, as clear commands like *lend* and *take back*.",
    code: "cmd",
    active: ["member", "librarian"],
    packet: { edge: "member-librarian", label: "lend(Harry Potter)" },
    calls: { member: "ask()", librarian: "lend()" },
  });

  s.prop("catalog", "Harry Potter", "lent", "warning");
  s.mem("catalog[Harry Potter]", "lent", "new");
  s.step({
    title: "The Catalog is updated",
    narrative: "`lend()` marks *Harry Potter* as **lent** in the Catalog.",
    insight: "The command only touches the write side; it doesn't care how readers see things.",
    code: "lend",
    active: ["librarian", "catalog"],
    packet: { edge: "librarian-catalog", label: "lent" },
    calls: { librarian: "lend()", catalog: "update()" },
  });

  s.prop("librarian", "last job", "take back Matilda", "accent");
  s.prop("catalog", "Matilda", "on shelf", "success");
  s.mem("catalog[Matilda]", "on shelf", "new");
  s.step({
    title: "Command: take back Matilda",
    narrative: "Another member returns *Matilda*. `takeBack()` marks it **on shelf** in the Catalog.",
    insight: "Commands change state; they don't return lists to read.",
    code: "return",
    active: ["librarian", "catalog"],
    packet: { edge: "librarian-catalog", label: "on shelf" },
    calls: { librarian: "takeBack()", catalog: "update()" },
  });

  const refresh = () => {
    s.prop("board", "available", "Matilda", "success");
    s.mem("board", "[Matilda]", "new");
    s.step({
      title: "A moment later: refresh the board",
      narrative: "The board is re-copied from the Catalog: Harry Potter comes off, Matilda goes up.",
      insight: "The read side catches up shortly after the write side; that small delay is the price of keeping them apart.",
      code: "sync",
      active: ["catalog", "board"],
      packet: { edge: "catalog-board", label: "available: Matilda", tone: "success" },
      calls: { board: "refresh()" },
    });
  };

  if (look === "before") {
    s.prop("reader", "sees", "Harry Potter (old!)", "warning");
    s.step({
      title: "A reader looks too early",
      narrative: "A reader checks the board **before** it's refreshed. It still says *Harry Potter* is available.",
      insight: "The board can be a moment out of date. For a library that's fine; the librarian's Catalog is always right.",
      code: "stale",
      active: ["reader", "board"],
      packet: { edge: "reader-board", label: "Harry Potter", tone: "warning", reverse: true },
      calls: { reader: "look()", board: "show()" },
    });
    refresh();
  } else {
    refresh();
  }

  s.prop("reader", "sees", "Matilda", "success");
  s.step({
    title: look === "before" ? "The reader looks again" : "The reader looks at the board",
    narrative: "The board now shows *available: Matilda*. The reader never opened the Catalog.",
    insight: look === "before" ? "Switch *Reader looks* to after to skip the out-of-date moment." : "Switch *Reader looks* to before to see the board lag behind.",
    code: "fresh",
    active: ["reader", "board"],
    packet: { edge: "reader-board", label: "Matilda", tone: "success", reverse: true },
    calls: { reader: "look()", board: "show()" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("member", 0, 0, {
    title: "Member",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "wants", value: "borrow Harry Potter" }],
    methods: ["ask()"],
  });
  s.uml("librarian", 0, 0, {
    title: "Librarian",
    stereotype: "class",
    icon: "key",
    props: [{ key: "last job", value: "—" }],
    methods: ["write()"],
  });
  s.uml("register", 0, 0, {
    title: "Register",
    stereotype: "god",
    icon: "database",
    tone: "danger",
    note: "everyone reads and writes here",
    props: [
      { key: "Harry Potter", value: "on shelf" },
      { key: "Matilda", value: "lent" },
    ],
    methods: ["rows"],
  });
  s.uml("reader", 0, 0, {
    title: "Reader",
    stereotype: "client",
    icon: "globe",
    props: [{ key: "sees", value: "—" }],
    methods: ["scan()"],
  });
  s.edge("member-librarian", "member", "librarian", { label: "lend" });
  s.edge("librarian-register", "librarian", "register", { variant: "chaos" });
  s.edge("reader-register", "reader", "register", { variant: "chaos" });

  s.prop("register", "Harry Potter", "lent", "warning").prop("register", "Matilda", "on shelf");
  s.prop("librarian", "last job", "lend + take back");
  s.step({
    title: "The librarian writes in the register",
    narrative: "Lend *Harry Potter*, take back *Matilda*: both written straight into the one big register.",
    insight: "So far, one book does everything.",
    code: "write",
    active: ["member", "librarian", "register"],
    packet: { edge: "librarian-register", label: "write" },
  });
  s.prop("reader", "sees", "scanning every row…", "warning");
  s.step({
    title: "Every reader scans the whole register",
    narrative: "To find available books, each reader reads every row and filters it themselves.",
    insight: "Readers need a simple list, but they get the librarian's working notes.",
    code: "scan",
    active: ["reader", "register"],
    packet: { edge: "reader-register", label: "read all rows", tone: "warning" },
  });
  s.mem("queue", "3 readers waiting", "error");
  s.step({
    title: "A queue forms at the register",
    narrative: "Three readers are hunched over the register, so the librarian has to wait to write the next loan.",
    insight: "Reading and writing in the same place slows both down.",
    code: "filter",
    active: ["reader", "librarian", "register"],
  });
  s.prop("register", "Matilda", "on shelf??", "danger");
  s.step({
    title: "A reader scribbles in it",
    narrative: "Since everyone has the register, a reader writes *on shelf??* next to Matilda. Now the record is wrong.",
    insight: "When anyone can write where everyone reads, nothing stays trustworthy.",
    code: "scribble",
    active: ["reader", "register"],
    packet: { edge: "reader-register", label: "scribble", tone: "danger" },
  });
  s.step({
    title: "The register is a mess",
    narrative: "Nobody is sure what's really on the shelf, not even the librarian.",
    insight: "Split the job: one place for changes, a separate simple view for looking.",
    code: "mess",
    active: ["register"],
  });
  return s.steps;
}

export const cqrs: PatternDefinition = {
  id: "cqrs",
  name: "CQRS",
  category: "distributed",
  tagline: "A librarian's catalog for changes, a notice board for readers",
  intent:
    "Keep *changing* data and *reading* data apart. Commands (lend, return) update one model; a separate read model (the notice board) is built from it, shaped for quick lookups, and updated a moment later.",
  defaultConfig: { look: "before" },
  controls: [
    {
      type: "select",
      key: "look",
      label: "Reader looks",
      options: [
        { value: "before", label: "Before board update", icon: "gauge" },
        { value: "after", label: "After board update", icon: "dashboard" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[6, 15], [32, 15], [58, 15], [84, 40], [58, 52]],
    edges: [[0, 1], [1, 2], [2, 3], [4, 3]],
  },
  snippets: () => import("./snippets/cqrs"),
  anti: {
    title: "One shared register",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Far more people **look** than **change**, like a shop's product page vs. stock updates.",
      "Readers want a different shape than writers keep (a simple *available books* list vs. full records).",
      "A short delay before readers see a change is acceptable.",
    ],
    avoidWhen: [
      "It's a small app where one simple table serves everyone fine.",
      "Readers must see every change **instantly** (like a bank balance right after a transfer).",
      "You don't want the extra work of keeping two copies in sync.",
    ],
    related: [
      { id: "observer", note: "The notice board is often refreshed by observing changes to the catalog." },
      { id: "command", note: "The write side is driven by command objects like *lend* and *take back*." },
      { id: "outbox", note: "An outbox can carry catalog changes to the read side without losing any." },
    ],
  },
  interview: {
    pitch:
      "CQRS **splits changing data from reading data**. In the library, the librarian updates the `Catalog`, and readers look at a `NoticeBoard` that shows only the available books. Each side has the shape it needs, and each can grow on its own. The cost is that the board is updated **a moment later**, so readers can see slightly old data.",
    followUps: [
      {
        level: "beginner",
        q: "What do the letters stand for?",
        a: "**Command Query Responsibility Segregation**. A **command** changes something: *lend this book*. A **query** only reads: *which books are free?* The idea is to handle the two with separate models.",
      },
      {
        level: "beginner",
        q: "Why not let everyone read the catalog?",
        a: "Readers would search the whole register, get in the librarian's way, and might even write in it. The board gives them a short, ready answer.",
      },
      {
        level: "experienced",
        q: "A reader sees a book on the board, but it's already lent. How do you handle that?",
        a: "This is **eventual consistency**: the board catches up shortly. The rule is that **decisions** are made against the catalog. So when the reader asks for the book, the librarian checks the real record and may say no. You can also show *updated 5 seconds ago*.",
      },
      {
        level: "experienced",
        q: "Do you need two databases?",
        a: "No. The simplest form is two sets of classes on the same database, or a **materialized view** for reads. Use a separate store only when reads need another shape or much more speed, such as a search engine for finding books.",
      },
      {
        level: "senior",
        q: "A user saves a change and doesn't see it on the next page. What are your options?",
        a: "Show the new value in the screen straight away, because you already know it. Or read **that user's** data from the write side for a few seconds. Or return a version number from the write, and wait until the read side has reached it. Choose per screen, since most screens don't need this.",
      },
      {
        level: "senior",
        q: "A bug filled the read side with wrong data. How do you fix it?",
        a: "The read side is only a **copy**, so rebuild it. Build a new one next to the old one from the catalog or from saved events, compare them, then switch. This only works if you planned for it: know how long a rebuild takes, and make the update code **idempotent**.",
      },
      {
        level: "senior",
        q: "How is this related to event sourcing?",
        a: "They're separate ideas that are often used together. **Event sourcing** stores every change as an event and works out the current state from them. CQRS only splits reads from writes. You can have CQRS with ordinary tables, and I'd start there, because event sourcing is much harder to undo later.",
      },
    ],
    tradeoffs: [
      "Fast reads in the right shape, but they can be a little old.",
      "Each side scales alone, but there's more code and one more thing that can fall behind.",
      "For a small app with one simple table, it isn't worth it.",
    ],
  },
  refactor: [
    {
      title: "Give the librarian its own Catalog",
      narrative: "The shared register is replaced by a `Catalog` that only the librarian writes to.",
      insight: "One door for changes keeps the record trustworthy.",
      code: "lend",
      cut: ["register"],
      add: ["catalog"],
      wire: ["librarian-catalog"],
    },
    {
      title: "Build a NoticeBoard from the Catalog",
      narrative: "A separate `NoticeBoard` is refreshed from the Catalog with just the *available* books.",
      insight: "The read side is shaped for readers, not for the librarian.",
      code: "refresh",
      add: ["board"],
      wire: ["catalog-board"],
    },
    {
      title: "Readers only look at the board",
      narrative: "Readers now glance at the board instead of scanning the register, and can't scribble in the Catalog.",
      insight: "Lookups get faster and changes stay safe.",
      code: "show",
      add: ["reader"],
      wire: ["reader-board"],
    },
  ],
};
