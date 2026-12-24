import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

type Effort = "low" | "normal" | "high";

/** How many candidates the last level keeps, what that costs, and how many of the true best 10 it finds. */
const EFFORT: Record<Effort, { keep: number; streets: number; ms: number; found: number; recall: string }> = {
  low: { keep: 10, streets: 200, ms: 1, found: 7, recall: "about 70%" },
  normal: { keep: 40, streets: 800, ms: 4, found: 9, recall: "about 90%" },
  high: { keep: 200, streets: 4000, ms: 15, found: 10, recall: "about 99%" },
};
const num = (n: number) => n.toLocaleString("en-US");

function build(config: PatternConfig): SimStep[] {
  const effort = readString<Effort>(config, "effort", ["low", "normal", "high"], "normal");
  const vegan = readBool(config, "vegan");
  const more = readBool(config, "more");
  const e = EFFORT[effort];
  const s = new Scene();

  s.infra("app", 0, 0, { caption: "recipe website", title: "Recipe app", icon: "search", props: [{ key: "search", value: "—" }] });
  s.infra("embed", 0, 0, { caption: "embedding model", title: "Text → numbers", icon: "hash", props: [{ key: "gives", value: "1,024 numbers" }] });
  s.infra("top", 0, 0, { caption: "level 2 · long jumps", title: "Motorways", icon: "network", props: [{ key: "recipes here", value: "3,900" }, { key: "compared", value: "0" }] });
  s.infra("mid", 0, 0, { caption: "level 1 · medium", title: "Main roads", icon: "network", props: [{ key: "recipes here", value: "62,500" }, { key: "compared", value: "0" }] });
  s.infra("streets", 0, 0, { caption: "level 0 · short", title: "Streets", icon: "grid", props: [{ key: "recipes here", value: "1,000,000" }, { key: "compared", value: "0" }] });
  s.group("map", { title: "The map: an HNSW index", members: ["top", "mid", "streets"], icon: "signpost" });
  s.infra("rows", 0, 0, { caption: "postgres table", title: "Recipes", icon: "database", status: "up", props: [{ key: "rows", value: "1,000,000" }, { key: "also stores", value: "title, diet" }] });
  s.edge("app-embed", "app", "embed", { label: "text" });
  s.edge("app-top", "app", "top", { label: "start here" });
  s.edge("top-mid", "top", "mid", { label: "go down" });
  s.edge("mid-streets", "mid", "streets", { label: "go down" });
  s.edge("streets-rows", "streets", "rows", { label: "ids" });

  let compared = 0;
  const show = (ms: string, fast = true) =>
    s.metric("comparisons", num(compared), { tone: fast ? "success" : "warning", bar: Math.min(1, compared / 10_000) }).metric("search time", ms, { tone: fast ? "success" : "warning" });

  s.mem("Tomato soup", "[0.12, -0.03, …]", "ref").mem("Iced tea", "[-0.41, 0.22, …]", "ref");
  s.step({
    title: "A million recipes, stored as points",
    narrative: "An embedding model turned every recipe into a list of numbers. Recipes that *mean* something similar have similar numbers, so they lie **close together**, like shops on a map.",
    insight: "Searching by meaning now has a simple shape: find the points closest to mine.",
    code: "store",
    active: ["rows", "streets"],
  });

  s.prop("app", "search", "warm food", "accent");
  s.mem("question", "[0.10, -0.05, …]", "new");
  s.step({
    title: "The question becomes a point too",
    narrative: "Someone types *“something hot for a cold day”*. The same model turns it into numbers, so it gets its own place on the map.",
    insight: "Use the same model for recipes and questions. Two models make two different maps.",
    code: "embed",
    active: ["app", "embed"],
    packet: { edge: "app-embed", label: "hot, cold day" },
    traffic: [{ edge: "app-embed", label: "1,024 numbers", tone: "success", reverse: true, delay: 0.6 }],
  });

  s.metric("compare with all", "1,000,000 · 400 ms", { tone: "warning" });
  s.step({
    title: "Comparing with everything is too slow",
    narrative: "The sure way is to measure the distance to **all 1,000,000 recipes**. That takes about 400 ms, for every single search.",
    insight: "You wouldn't drive down every street in the country to find one house. A map lets you skip almost all of them.",
    code: "brute",
    active: ["streets", "rows"],
    packet: { edge: "streets-rows", label: "how far?", tone: "warning" },
    traffic: [1, 2, 3, 4, 5].map((n) => ({ edge: "streets-rows", label: "how far?", tone: "warning" as const, delay: n * 0.16 })),
  });

  compared = 50;
  s.prop("top", "compared", "50", "accent");
  show("< 1 ms");
  s.mem("nearest so far", "Pasta bake", "value");
  s.step({
    title: "Motorways: take big jumps",
    narrative: "The search starts on the top level. Only a few recipes are here, with **long links** between them. It always moves to the neighbour closest to the question.",
    insight: "A few jumps cross the whole map, just as a motorway takes you to the right region.",
    code: "top",
    active: ["app", "top"],
    packet: { edge: "app-top", label: "the question" },
  });

  compared = 100;
  s.prop("mid", "compared", "50", "accent");
  show("< 1 ms");
  s.mem("nearest so far", "Potato stew", "value");
  s.step({
    title: "Main roads: get closer",
    narrative: "When no neighbour is closer, the search **goes down one level** and carries on from the same recipe. This level has more recipes and shorter links.",
    insight: "Each level starts where the last one stopped, so no work is wasted.",
    code: "mid",
    active: ["top", "mid"],
    packet: { edge: "top-mid", label: "go lower" },
  });

  compared += e.streets;
  s.prop("streets", "compared", num(e.streets), "accent");
  show(`${e.ms} ms`);
  s.mem("nearest so far", "Tomato soup", "new").mem("candidates kept", e.keep, "value");
  s.step({
    title: "Streets: look around carefully",
    narrative: `The lowest level has every recipe. Here the search keeps the best **${e.keep}** it has seen and checks *their* neighbours too, until nothing closer turns up.`,
    insight: `${num(compared)} comparisons instead of 1,000,000. That is the whole trick.`,
    code: "bottom",
    active: ["mid", "streets"],
    packet: { edge: "mid-streets", label: "go lower" },
  });

  if (vegan) {
    const left = Math.round(e.keep * 0.03);
    s.prop("app", "search", "warm + vegan", "accent");
    s.mem("rule", "diet = 'vegan' (3 in 100)", "ref").mem("vegan so far", `${left} of 10`, "error");
    s.step({
      title: "Only vegan recipes, please",
      narrative: `The reader ticks *vegan*, and only 3 in 100 recipes are. Of the ${e.keep} candidates, ${left === 0 ? "**almost none** are" : left === 1 ? "about **1** is" : `about **${left}** are`} left. The page needs 10.`,
      insight: "Filtering *after* the search can leave you with almost nothing, although good matches exist.",
      code: "filter",
      active: ["app", "streets"],
    });
    compared = 7000;
    s.prop("streets", "compared", "6,900", "warning");
    show("25 ms", false);
    s.mem("vegan so far", "10 of 10", "new").mem("nearest so far", "Lentil soup", "new");
    s.step({
      title: "Keep walking until ten match",
      narrative: "So the search walks on, street by street, and checks the rule as it goes. After about 330 candidates it has its **10 vegan recipes**.",
      insight: "For a very rare label, a normal index on that column is better: pick those few rows first, then compare them all.",
      code: "filter",
      active: ["streets", "rows"],
      packet: { edge: "streets-rows", label: "vegan?" },
      traffic: [
        { edge: "streets-rows", label: "no", tone: "warning", reverse: true, delay: 0.35 },
        { edge: "streets-rows", label: "vegan?", delay: 0.5 },
        { edge: "streets-rows", label: "yes", tone: "success", reverse: true, delay: 0.9 },
      ],
    });
  }

  s.prop("app", "search", "10 results", "success");
  s.step({
    title: "Get the titles, show the page",
    narrative: `The map gives 10 ids, and the table gives their titles. The top hit is ${vegan ? "**Lentil soup**" : "**Tomato soup**"}, although the question never said *soup*.`,
    insight: "Here map and table live in the same Postgres, thanks to the `pgvector` extension. For most apps that is enough.",
    code: "rows",
    active: ["app", "top", "mid", "streets", "rows"],
    packet: { edge: "streets-rows", label: "10 ids" },
    traffic: [
      { edge: "streets-rows", label: "10 titles", tone: "success", reverse: true, delay: 0.25 },
      { edge: "mid-streets", label: "results", tone: "success", reverse: true, delay: 0.5 },
      { edge: "top-mid", label: "results", tone: "success", reverse: true, delay: 0.75 },
      { edge: "app-top", label: "results", tone: "success", reverse: true, delay: 1 },
    ],
  });

  const tone = effort === "low" ? "danger" : effort === "normal" ? "accent" : "success";
  s.metric("recall", e.recall, { tone, bar: e.found / 10 });
  s.mem("true best 10", `found ${e.found}, missed ${10 - e.found}`, e.found === 10 ? "new" : "error");
  s.step({
    title: e.found === 10 ? "Fast, and this time nothing missed" : `Fast, but it missed ${10 - e.found === 1 ? "one" : 10 - e.found}`,
    narrative:
      effort === "high"
        ? "Compare it with the slow, exact search: all **10 of the true best 10** are here. Keeping 200 candidates finds nearly everything, but each search costs more."
        : `Compare it with the slow, exact search: **${e.found} of the true best 10** are here. The search never turned into the street where the other ${10 - e.found === 1 ? "one lives" : "ones live"}.`,
    insight: "This share is called **recall**. You choose it: keep more candidates and you miss less, but wait longer.",
    code: "recall",
    active: ["app", "streets"],
  });

  if (more) {
    compared += 100;
    s.prop("rows", "rows", "100,000,000", "warning").prop("top", "recipes here", "390,000").prop("mid", "recipes here", "6,250,000").prop("streets", "recipes here", "100,000,000", "warning");
    s.metric("compare with all", "100,000,000 · 40 s", { tone: "danger" });
    show(`about ${vegan ? 25 : e.ms + 1} ms`, !vegan);
    s.step({
      title: "100 times more recipes",
      narrative: `Comparing with all of them would now take **40 seconds**. The map just gets one or two extra levels on top, so a search needs only about **${num(compared)}** comparisons.`,
      insight: "The work grows by a small step each time the data gets many times bigger. A phone book works the same way.",
      code: "build",
      active: ["top", "mid", "streets"],
      packet: { edge: "app-top", label: "the question" },
      traffic: [
        { edge: "top-mid", label: "down", delay: 0.35 },
        { edge: "mid-streets", label: "down", delay: 0.7 },
      ],
    });
    s.patchInfra("streets", { status: "busy", load: 0.95 });
    s.metric("memory for vectors", "4 GB → 400 GB", { tone: "danger", bar: 0.95 });
    s.step({
      title: "Now memory is the problem",
      narrative: "Each recipe has 1,024 numbers of 4 bytes, about 4 KB. A hundred million of them need **400 GB**, and the map should fit in memory to stay fast.",
      insight: "This is when people store smaller numbers, split the data over several machines, or move to a separate vector database.",
      code: "store",
      active: ["streets"],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("app", 0, 0, { caption: "recipe website", title: "Recipe app", icon: "search", props: [{ key: "search", value: "—" }] });
  s.infra("rows", 0, 0, { caption: "postgres table", title: "Recipes", icon: "database", status: "up", props: [{ key: "rows", value: "1,000,000" }, { key: "map", value: "none" }], load: 0.1 });
  s.edge("app-rows", "app", "rows", { label: "read everything", variant: "chaos" });
  s.metric("search time", "—");
  s.mem("they want", "Tomato soup", "ref").mem("they typed", "something hot…", "value");

  s.prop("app", "search", "hot, cold day", "accent");
  s.step({
    title: "Search for the exact words",
    narrative: "Someone looks for *“something hot for a cold day”*. The app asks the table for recipes with **those words**, and finds nothing.",
    insight: "“Tomato soup” is what they want, but it shares no word with the question.",
    code: "words",
    active: ["app", "rows"],
    packet: { edge: "app-rows", label: "these words?" },
    traffic: [{ edge: "app-rows", label: "0 results", tone: "danger", reverse: true, delay: 0.6 }],
  });

  s.patchInfra("rows", { load: 0.4 });
  s.metric("search time", "400 ms", { tone: "warning", bar: 0.2 });
  s.mem("compared per search", "1,000,000 recipes", "value");
  s.step({
    title: "Search by meaning, but read everything",
    narrative: "Now each recipe has its numbers, and the app measures the distance to **all 1,000,000**. It finds the soup, after 400 ms.",
    insight: "The answer is exactly right, and for a few thousand rows this is the best way.",
    code: "all",
    active: ["app", "rows"],
    packet: { edge: "app-rows", label: "compare all" },
    traffic: [{ edge: "app-rows", label: "Tomato soup", tone: "success", reverse: true, delay: 0.8 }],
  });

  s.prop("rows", "rows", "5,000,000", "warning").patchInfra("rows", { load: 0.7 });
  s.metric("search time", "2 s", { tone: "danger", bar: 0.6 });
  s.mem("compared per search", "5,000,000 recipes", "error");
  s.step({
    title: "More recipes, longer wait",
    narrative: "The site grows to **5 million** recipes. Five times the data means five times the wait: 2 seconds per search.",
    insight: "The work grows as fast as the table, and nobody waits 2 seconds for a search box.",
    code: "grow",
    active: ["rows"],
  });

  s.patchInfra("rows", { status: "busy", load: 1 });
  s.metric("answered", "4 of 50 / s", { tone: "danger" });
  s.step({
    title: "Dinner time: 50 searches a second",
    narrative: "Each search keeps one processor core busy for 2 seconds. With 8 cores the server finishes **4 a second**, but 50 arrive.",
    insight: "Every person repeats the same walk through all 5 million recipes.",
    code: "busy",
    active: ["app", "rows"],
    packet: { edge: "app-rows", label: "compare all", tone: "warning" },
    traffic: [1, 2, 3, 4].map((n) => ({ edge: "app-rows", label: "compare all", tone: "warning" as const, delay: n * 0.18 })),
  });

  s.patchInfra("rows", { status: "down", load: 1 });
  s.metric("search time", "no answer", { tone: "danger", bar: 1 });
  s.mem("waiting after 10 s", "460 people", "error");
  s.step({
    title: "The whole site stops",
    narrative: "After 10 seconds **460 people** are waiting. Normal pages use the same database, so they stop loading too.",
    insight: "A slow search doesn't only hurt the search box: it takes everything beside it down.",
    code: "down",
    active: ["app", "rows"],
    packet: { edge: "app-rows", label: "timeout", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const vectorDb: PatternDefinition = {
  ...lessonInfo("vectorDb"),
  intent: "Find the items closest in meaning among millions, by following a map of neighbours instead of comparing them all.",
  controls: [
    {
      type: "select",
      key: "effort",
      label: "Search effort",
      options: [
        { value: "low", label: "Low", icon: "zap" },
        { value: "normal", label: "Normal", icon: "gauge" },
        { value: "high", label: "High", icon: "target" },
      ],
    },
    { type: "toggle", key: "vegan", label: "Only vegan recipes", icon: "badge" },
    { type: "toggle", key: "more", label: "100× more recipes", icon: "trending" },
  ],
  defaultConfig: { effort: "normal", vegan: false, more: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/vectorDb"),
  anti: { title: "Compare with every recipe", build: buildAnti },
  guide: {
    useWhen: [
      "People search by **meaning**, not by exact words: help articles, products, photos, songs.",
      "You give an AI the right pages to read before it answers (RAG).",
      "You look for near-duplicates or “more like this” among hundreds of thousands of items or more.",
    ],
    avoidWhen: [
      "You have **a few thousand items**: comparing with all of them is quick and never misses.",
      "People search for exact things, such as an order number or a name. Use a normal index or text search.",
      "You already run Postgres and have up to a few million items: add `pgvector` before you add a new database.",
    ],
    related: [
      { id: "embeddings", note: "How text becomes the numbers that this map is built from." },
      { id: "rag", note: "The most common use: find the right pages, then let the model answer from them." },
      { id: "dbIndexes", note: "The same idea for exact values: a small structure that saves you from reading the whole table." },
    ],
  },
  interview: {
    pitch:
      "A vector database stores items as lists of numbers and finds the ones **closest to a question**. Comparing with every item is exact but slow, so it builds an index. The usual one, **HNSW**, is a map with levels: motorways first, then main roads, then streets. A search reads about a thousand items instead of a million. The price is that it's **approximate**: it may miss a good match, and I tune that with the search effort.",
    followUps: [
      {
        level: "beginner",
        q: "What does “closest” mean here?",
        a: "Each item is a point, and we measure how far apart two points are. For text the usual measure is **cosine distance**: it looks at whether two lists of numbers point in the same direction. A small distance means a similar meaning.",
      },
      {
        level: "beginner",
        q: "Why not use a normal database index?",
        a: "A normal index keeps values sorted in one line, so it's good at *equal to* and *between*. A vector has about a thousand numbers, and there is no single order that keeps similar ones together. So we link each point to its neighbours instead.",
      },
      {
        level: "experienced",
        q: "How do you measure recall, and what do you do when it's too low?",
        a: "Take a few hundred real questions, run the exact search and the fast search, and count how many of the true best 10 come back. If it's too low, raise the search effort (`ef_search` in pgvector, 40 by default). If that isn't enough, build the index with more links per point.",
      },
      {
        level: "experienced",
        q: "Why can a filter give too few results?",
        a: "The index finds the closest candidates first, and the filter then throws most of them away. Newer versions of pgvector keep searching until enough rows match. For a rare value, use a normal index on that column. For a few common values, build one vector index per value.",
      },
      {
        level: "experienced",
        q: "What is IVF, and how is it different from HNSW?",
        a: "IVF sorts all points into groups, then looks only in the few groups nearest to the question. It builds faster and needs less memory. HNSW usually finds more at the same speed, but it takes more memory and longer to build.",
      },
      {
        level: "senior",
        q: "When would you leave Postgres for a separate vector database?",
        a: "When the index no longer fits in one machine's memory, when vector searches slow down normal traffic, or when I need it split over many machines. Until then, one database is simpler: rows and vectors change in the same transaction, and there is nothing to keep in sync.",
      },
      {
        level: "senior",
        q: "You want to change the embedding model. How do you do it safely?",
        a: "Vectors of two models can't be compared, so everything must be computed again. Add a second column, fill it in the background and build its index. Compare search quality on real questions, switch the reads over, and drop the old column later.",
      },
    ],
    tradeoffs: [
      "An HNSW index is very fast, but it's approximate and may miss a good match.",
      "More search effort finds more, and every search takes longer.",
      "One Postgres for everything is simple; a separate vector database grows further, but you must keep the two in sync.",
    ],
    numbers: [
      "1 million vectors × 1,024 numbers × 4 bytes ≈ 4 GB",
      "About 1,000 comparisons instead of 1,000,000 (for example)",
      "pgvector defaults: 16 links per point, 40 candidates per search",
    ],
  },
  refactor: [
    {
      title: "Turn text into numbers",
      narrative: "Send recipes and questions through the same embedding model, so that similar meanings get similar numbers.",
      insight: "Fixes “no result”: the soup is found although no word matches.",
      code: "embed",
      add: ["embed"],
      wire: ["app-embed"],
    },
    {
      title: "Link every recipe to its neighbours",
      narrative: "Build the lowest level of the map: each recipe knows the few recipes closest to it.",
      insight: "The search can now walk towards the answer instead of reading the whole table.",
      code: "bottom",
      cut: ["app-rows"],
      add: ["streets", "map", "rows"],
      wire: ["streets-rows"],
    },
    {
      title: "Add main roads and motorways",
      narrative: "Put a few recipes on higher levels with longer links, and start every search at the top.",
      insight: "Big jumps first, small steps last: about 900 comparisons instead of a million.",
      code: "top",
      add: ["mid", "top", "map"],
      wire: ["app-top", "top-mid", "mid-streets"],
    },
    {
      title: "Check what you miss",
      narrative: "Run some searches both ways and count how many of the true best 10 the fast one finds.",
      insight: "Without this number you can't tell a good index from a bad one.",
      code: "recall",
    },
  ],
};
