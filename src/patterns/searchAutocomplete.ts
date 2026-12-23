import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function build(config: PatternConfig): SimStep[] {
  const trend = readBool(config, "trend");
  const late = readBool(config, "late");
  const s = new Scene();
  s.infra("phone", 0, 0, { caption: "phone", title: "Maya", icon: "phone", props: [{ key: "typed", value: "—" }, { key: "list", value: "empty" }] });
  s.infra("api", 0, 0, { caption: "service", title: "Suggest service", icon: "search", status: "up", props: [{ key: "finds by", value: "first letters" }], load: 0.2 });
  s.edge("phone-api", "phone", "api", { label: "GET /suggest" });
  s.metric("searches a day", "100 million").metric("answer time", "—");
  s.step({
    title: "Ask, then estimate",
    narrative: "**100 million** searches a day, about 5 suggestion requests for each one. That's 500 million a day, or roughly **6,000 a second**. An answer must be there in 100 ms.",
    insight: "It's read far more often than it changes. So do the hard work **before** anyone asks.",
    code: "suggest",
    active: ["phone", "api"],
  });

  s.prop("phone", "typed", "ne", "accent");
  s.mem("waits", "100 ms after a key", "ref");
  s.step({
    title: "Don't ask on every key",
    narrative: "Maya types **n**, then **e**. The phone waits until she pauses for **100 ms**, and only then sends one request.",
    insight: "This is called *debounce*. It saves more than half of the requests, and nobody notices.",
    code: "wait",
    active: ["phone"],
  });

  s.infra("cache", 0, 0, { caption: "Redis", title: "Hot prefixes", icon: "zap", status: "up", props: [{ key: "ne", value: "not here yet" }] });
  s.edge("api-cache", "api", "cache", { label: "look here first" });
  s.step({
    title: "Look in the cache first",
    narrative: "Many people type the same first letters. So the service looks in a **cache** first. This time, *ne* isn't there.",
    insight: "A few thousand short beginnings cover most of the traffic. The phone keeps a small cache too, for when you press backspace.",
    code: "cache",
    active: ["api", "cache"],
    packet: { edge: "phone-api", label: "q=ne" },
    traffic: [{ edge: "api-cache", label: "ne?", delay: 0.5 }],
  });

  s.infra("table", 0, 0, { caption: "key-value store", title: "Suggestions", icon: "database", status: "up", props: [{ key: "ne", value: "netflix, news, new york" }, { key: "net", value: "netflix, netball" }] });
  s.edge("api-table", "api", "table", { label: "one lookup" });
  s.prop("cache", "ne", "netflix, news, …", "success");
  s.mem("ne", "netflix, news, new york", "new");
  s.step({
    title: "The answer is already there",
    narrative: "The table has one row for each beginning, with the best answers **ready to use**. No search, no sorting: just one lookup by *ne*.",
    insight: "You can also keep it in memory as a **trie**: a tree with one letter per step. The idea is the same: store the best words at each node.",
    code: "lookup",
    active: ["api", "table", "cache"],
    packet: { edge: "api-table", label: "ne" },
    traffic: [{ edge: "api-table", label: "3 words", tone: "success", reverse: true, delay: 0.5 }],
  });

  s.prop("phone", "list", "netflix, news, new york", "success");
  s.metric("answer time", "30 ms", { tone: "success", bar: 0.3 });
  s.step({
    title: "Maya sees the list",
    narrative: "It took **30 ms**. The answer also says *keep this for an hour*, so the phone and the CDN can answer the next *ne* themselves.",
    insight: "Old suggestions hurt nobody. That's why you can cache them so freely.",
    code: "show",
    active: ["phone", "api"],
    packet: { edge: "phone-api", label: "3 words", tone: "success", reverse: true },
  });

  if (late) {
    s.prop("phone", "typed", "net", "accent").prop("phone", "list", "netflix, netball", "success");
    s.mem("answer for \"ne\"", "too late, ignored", "error");
    s.step({
      title: "An old answer comes in late",
      narrative: "Maya types **t**. The answer for *net* arrives first, and a slow second answer for *ne* comes after it. The phone sees that it's for the **old** text and ignores it.",
      insight: "Without this check, the list jumps back to the wrong words. Networks don't keep the order.",
      code: "late",
      active: ["phone", "api"],
      packet: { edge: "phone-api", label: "net", tone: "success", reverse: true },
      traffic: [{ edge: "phone-api", label: "ne, old", tone: "danger", reverse: true, delay: 0.6 }],
    });
  }

  s.infra("log", 0, 0, { caption: "event log · Kafka", title: "Searches", icon: "partition", status: "up", props: [{ key: "newest", value: "netflix", tone: "accent" }] });
  s.edge("phone-log", "phone", "log", { label: "what was picked" });
  s.step({
    title: "Write down what she picked",
    narrative: "Maya taps *netflix*. The app sends that as a small **event** to a log. This doesn't slow her search down.",
    insight: "Saving only 1 of 100 searches is often enough. You need the order of the words, not exact numbers.",
    code: "log",
    active: ["phone", "log"],
    packet: { edge: "phone-log", label: "netflix" },
  });

  s.infra("job", 0, 0, { caption: "job · every hour", title: "Count and rank", icon: "settings", status: "up", props: [{ key: "netflix", value: "8,200" }, { key: "news", value: "6,900" }] });
  s.edge("log-job", "log", "job", { label: "reads" }).edge("job-table", "job", "table", { label: "new table" });
  s.step({
    title: "Count in the background",
    narrative: "Once an hour a job counts the searches. For each word it goes through all its beginnings (*n*, *ne*, *net*, …) and keeps the **top 5** for each.",
    insight: "The job also throws out words that are rude, private or dangerous. Nobody should see them in a list.",
    code: "count",
    active: ["log", "job"],
    packet: { edge: "log-job", label: "searches" },
  });

  s.prop("table", "version", "14:00", "success");
  s.mem("table", "switched to 14:00", "new");
  s.step({
    title: "Swap the whole table",
    narrative: "The job writes a **new** table next to the old one. When it's complete, the service switches over. If something looks wrong, it switches back.",
    insight: "Readers never see a half-finished table. It's the same idea as a blue-green release.",
    code: "swap",
    active: ["job", "table"],
    packet: { edge: "job-table", label: "table 14:00", tone: "success" },
  });

  if (trend) {
    s.infra("recent", 0, 0, { caption: "last 10 minutes", title: "Rising words", icon: "trending", status: "up", tone: "accent", props: [{ key: "new comet", value: "+900%", tone: "accent" }] });
    s.edge("log-recent", "log", "recent", { label: "live" }).edge("recent-cache", "recent", "cache", { label: "updates" });
    s.prop("cache", "ne", "new comet, netflix, …", "accent");
    s.step({
      title: "A comet appears, and everyone searches",
      narrative: "The hourly job is too slow for this. A second, small counter watches only the **last 10 minutes**, and puts words that rise fast into the cache.",
      insight: "Big and slow for the normal case, small and fast for the news. You add the two together.",
      code: "trend",
      active: ["log", "recent", "cache"],
      packet: { edge: "log-recent", label: "new comet" },
      traffic: [{ edge: "recent-cache", label: "ne → new comet", tone: "success", delay: 0.5 }],
    });
  }

  s.mem("reads", "one lookup", "ref").mem("writes", "once an hour", "ref");
  s.step({
    title: "Fast to read, slow to change",
    narrative: "Typing touches only the phone, the cache and one lookup. All the heavy work happens **in the background**, where nobody waits.",
    insight: "Many designs come down to this choice: do the work when you **write**, or when you **read**.",
    code: "suggest",
    active: ["phone", "api", "cache", "table"],
    packet: { edge: "phone-api", label: "q=new" },
    traffic: [{ edge: "api-cache", label: "new", tone: "success", delay: 0.4 }],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("phone", 0, 0, { caption: "phone", title: "Maya", icon: "phone", props: [{ key: "typed", value: "n, ne, net, netf" }] });
  s.infra("api", 0, 0, { caption: "app server", title: "Search API", icon: "server", status: "up", props: [{ key: "requests", value: "4 for one word" }], load: 0.4 });
  s.infra("db", 0, 0, { caption: "SQL database", title: "All searches", icon: "database", status: "up", props: [{ key: "rows", value: "2 billion" }] });
  s.edge("phone-api-x", "phone", "api", { variant: "chaos" }).edge("api-db-x", "api", "db", { variant: "chaos" });
  s.metric("answer time", "—");
  s.step({
    title: "A request for every key",
    narrative: "Each letter sends a request at once. Typing *netflix* makes **seven**, and Maya looks at only one of the answers.",
    insight: "Most of the work is for lists that nobody reads.",
    code: "each",
    active: ["phone", "api"],
    packet: { edge: "phone-api-x", label: "n" },
    traffic: [{ edge: "phone-api-x", label: "ne", delay: 0.3 }, { edge: "phone-api-x", label: "net", delay: 0.6 }],
  });
  s.patchInfra("db", { status: "busy" });
  s.prop("db", "working on", "LIKE 'ne%'", "danger");
  s.metric("answer time", "3 s", { tone: "danger", bar: 1 });
  s.step({
    title: "Search and sort, every time",
    narrative: "The database finds all searches that start with *ne*, **counts** them, **sorts** them, and takes five. That's millions of rows for one key press.",
    insight: "An index finds the rows quickly, but they must still be counted. And the answer is nearly the same each time.",
    code: "like",
    active: ["api", "db"],
    packet: { edge: "api-db-x", label: "LIKE 'ne%'", tone: "danger" },
  });
  s.patchInfra("db", { status: "down" });
  s.patchInfra("api", { load: 1, status: "busy" });
  s.mem("orders, logins", "slow too", "error");
  s.step({
    title: "It slows down everything else",
    narrative: "The same database also holds users and orders. At noon many people search, and now **logging in** is slow as well.",
    insight: "A nice extra should never be able to break the main thing.",
    code: "shared",
    active: ["api", "db"],
    packet: { edge: "api-db-x", label: "timeout", tone: "danger", reverse: true },
  });
  s.prop("phone", "typed", "netflix").prop("phone", "list", "for \"ne\"", "danger");
  s.mem("list", "wrong words", "error");
  s.step({
    title: "The list jumps back",
    narrative: "The answers arrive in **any order**. The one for *ne* was slow and comes last, so it replaces the right list.",
    insight: "Nobody checks which text an answer belongs to.",
    code: "jump",
    active: ["phone", "api"],
    packet: { edge: "phone-api-x", label: "for ne", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const searchAutocomplete: PatternDefinition = {
  ...lessonInfo("searchAutocomplete"),
  intent: "Show good suggestions while someone types, within 100 ms. The trick: work out the answers in the background, so that each key press is only one lookup.",
  controls: [
    { type: "toggle", key: "trend", label: "Big news breaks", icon: "trending" },
    { type: "toggle", key: "late", label: "A slow answer", icon: "timer" },
  ],
  defaultConfig: { trend: false, late: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/searchAutocomplete"),
  anti: { title: "Search the database on every key", build: buildAnti },
  guide: {
    useWhen: [
      "An interviewer asks for search suggestions, a type-ahead or \"top 5 of anything\".",
      "The same questions are asked again and again, and an answer may be an hour old.",
      "Reading must be very fast, and changes may take their time.",
    ],
    avoidWhen: [
      "The list is short, such as countries. Send all of them once and filter on the phone.",
      "You search inside long texts. That needs a search engine with an index of words.",
      "Results must be exact this second, such as free seats. Ask the database directly.",
    ],
    related: [
      { id: "cacheAside", note: "The hot beginnings are answered from a cache." },
      { id: "kafkaGroups", note: "Searches go into a log, and the counting jobs read from it." },
      { id: "cqrs", note: "The same idea with a name: one shape for writing, another one for reading." },
      { id: "newsFeed", note: "Also prepares the answer early, so that opening the app is fast." },
    ],
  },
  interview: {
    pitch:
      "People type far more often than the top words change, so I prepare the answers **before** they are needed. A table holds the best five words for every beginning, such as *ne*. A key press is then one lookup, mostly answered from a cache. The phone waits 100 ms before it asks, and ignores old answers. Picked words go to a log, and an hourly job counts them and swaps in a **new table**. A small extra counter catches big news.",
    followUps: [
      {
        level: "beginner",
        q: "Why not just use `LIKE 'ne%'`?",
        a: "It works for a small table. With billions of searches, the database must find, count and sort millions of rows on **every key press**. The answer is nearly the same each time, so it's better to work it out once.",
      },
      {
        level: "beginner",
        q: "What is a trie?",
        a: "A tree with one **letter** per step. You follow *n*, then *e*, and everything below starts with *ne*. If each node also keeps its best five words, you don't need to look further down.",
      },
      {
        level: "beginner",
        q: "What is debounce?",
        a: "Waiting for a short pause before you act. The phone starts a 100 ms timer on each key, and a new key starts it again. So only the last text is sent.",
      },
      {
        level: "experienced",
        q: "How big is the table?",
        a: "Take 10 million words with about 20 beginnings each: at most 200 million rows, and many are shared. With 100 bytes per row, that's up to 20 GB. Stop at 20 letters, and leave out words that almost nobody searches. It then fits in the memory of a few machines.",
      },
      {
        level: "experienced",
        q: "How do you split it over several machines?",
        a: "By the beginning. But not simply by first letter: *s* is far more common than *x*. I'd hash the whole beginning, or split by ranges with the same traffic. Every request then needs only **one** machine.",
      },
      {
        level: "experienced",
        q: "What about typing mistakes?",
        a: "First look for the exact beginning. If there are few results, try words that are **one letter** away, and rank them lower. Common mistakes, such as *netflx*, can be put in the table as their own rows by the same job.",
      },
      {
        level: "senior",
        q: "How would you make suggestions personal?",
        a: "Keep the shared list as it is, because it's cached for everyone. Then mix in a few of the user's **own** recent searches, on the phone itself. It's fast, the server learns less about people, and the cache still works.",
      },
      {
        level: "senior",
        q: "People try to push rude or false words into the list. What do you do?",
        a: "Count each **person** once per word and day, not each search. A word must be searched by many different people before it can show up. A blocked list is applied when the table is built, **and** once more when answering, so that a bad word can be removed within seconds.",
      },
      {
        level: "senior",
        q: "How do you know the suggestions are any good?",
        a: "Measure how often people pick one, how far down it was, and how many letters they typed before. Try a new ranking on a few percent of the users first. Also watch the answer time: a slightly worse list that arrives in 30 ms often beats a better one in 200 ms.",
      },
    ],
    tradeoffs: [
      "Preparing every beginning makes reading trivial, but it takes space, and new words show up late.",
      "A longer wait before asking saves requests, but the list feels slow. 100 to 200 ms is a good range.",
      "Long caching saves servers, but a bad suggestion stays visible for longer.",
    ],
    numbers: [
      "100 million searches × 5 requests = 500 million a day ≈ 6,000 a second, and about twice that at busy times",
      "People notice a delay above about 100 ms, network included",
      "10 million words × 20 beginnings × 100 bytes ≈ 20 GB",
    ],
  },
  refactor: [
    {
      title: "Ask less often",
      narrative: "The phone waits for a short pause and ignores old answers.",
      insight: "The cheapest request is the one you don't send.",
      code: "wait",
      cut: ["phone-api-x"],
      add: ["phone", "api"],
      wire: ["phone-api"],
    },
    {
      title: "Prepare the answers",
      narrative: "Instead of counting two billion rows, the service reads one row from a ready-made table.",
      insight: "The main database has nothing to do with suggestions any more.",
      code: "lookup",
      cut: ["db"],
      add: ["table"],
      wire: ["api-table"],
    },
    {
      title: "Keep the hot ones in memory",
      narrative: "Short beginnings are asked all the time, so they are answered from a cache.",
      insight: "The table now sees only a small part of the traffic.",
      code: "cache",
      add: ["cache"],
      wire: ["api-cache"],
    },
    {
      title: "Learn from what people pick",
      narrative: "Picked words go to a log. An hourly job counts them and writes a new table.",
      insight: "Counting is slow, but nobody is waiting for it.",
      code: "count",
      add: ["log", "job"],
      wire: ["phone-log", "log-job", "job-table"],
    },
  ],
};
