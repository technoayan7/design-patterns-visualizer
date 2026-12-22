import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function build(config: PatternConfig): SimStep[] {
  const celebrity = readBool(config, "celebrity");
  const crash = readBool(config, "crash");
  const inactive = readBool(config, "inactive");
  const s = new Scene();

  s.infra("author", 0, 0, { caption: "author", title: "Asha", icon: "phone", props: [{ key: "followers", value: "3" }] });
  s.infra("reader", 0, 0, { caption: "follower", title: "Ben", icon: "phone", props: [{ key: "top of feed", value: "—" }] });
  s.infra("api", 0, 0, { caption: "app servers", title: "Feed service", icon: "server", status: "up", load: 0.1 });
  s.infra("posts", 0, 0, {
    caption: "database · source of truth",
    title: "Posts",
    icon: "database",
    status: "up",
    props: [{ key: "newest", value: "p100" }],
    load: 0.1,
  });
  s.infra("queue", 0, 0, { caption: "kafka · topic", title: "new-posts", icon: "partition", status: "up", props: [{ key: "waiting", value: "0" }] });
  s.infra("fanout", 0, 0, {
    caption: "background",
    title: "Fan-out worker",
    icon: "split",
    status: "up",
    props: [{ key: "feeds updated", value: "0" }],
  });
  s.infra("graph", 0, 0, { caption: "database", title: "Follows", icon: "users", status: "up", props: [{ key: "Asha", value: "Ben, Chen, Dia" }] });
  s.infra("feeds", 0, 0, {
    caption: "redis · lists",
    title: "Feeds",
    icon: "zap",
    status: "up",
    props: [
      { key: "Ben", value: "p100, p98" },
      { key: "Chen", value: "p99" },
      { key: "Dia", value: "p97" },
    ],
    load: 0.1,
  });
  s.edge("author-api", "author", "api", { label: "post" });
  s.edge("reader-api", "reader", "api", { label: "open feed" });
  s.edge("api-posts", "api", "posts", { label: "SQL" });
  s.edge("api-queue", "api", "queue", { label: "new post" });
  s.edge("queue-fanout", "queue", "fanout", { label: "next post" });
  s.edge("fanout-graph", "fanout", "graph", { label: "who follows?" });
  s.edge("fanout-feeds", "fanout", "feeds", { label: "add post id" });
  s.edge("api-feeds", "api", "feeds", { label: "read list" });

  s.metric("feed opens", "20,000 / s", { tone: "warning", bar: 0.6 }).metric("new posts", "200 / s", { tone: "success", bar: 0.05 }).metric("feed load time", "—");
  s.mem("Ben follows", "200 people", "value").mem("p101", "not written yet", "null");
  s.step({
    title: "People read far more than they post",
    narrative: "A feed shows the newest posts from everyone you follow. For each new post, the feed is opened about **100 times**.",
    insight: "So do the hard work once, when someone posts, and keep opening the feed cheap.",
    code: "feeds",
    active: ["author", "reader", "api", "feeds"],
  });

  s.prop("posts", "newest", "p101", "accent").prop("queue", "waiting", "1", "accent");
  s.mem("p101", '"Beach day!" by Asha', "new");
  s.step({
    title: "Asha posts a photo",
    narrative: "The post is saved in the database as **p101**, and a small *new post* event goes into Kafka. Asha sees **Posted** right away.",
    insight: "Asha waits for one save and one event, however many followers there are.",
    code: "post",
    active: ["author", "api", "posts", "queue"],
    packet: { edge: "author-api", label: "Beach day!" },
    traffic: [
      { edge: "api-posts", label: "INSERT p101", delay: 0.4 },
      { edge: "api-queue", label: "p101", delay: 0.6 },
      { edge: "author-api", label: "Posted ✓", tone: "success", reverse: true, delay: 0.9 },
    ],
  });

  s.prop("graph", "Asha", celebrity ? "10 million" : "Ben, Chen, Dia", celebrity ? "warning" : "accent");
  if (celebrity) s.prop("author", "followers", "10 million", "warning");
  s.mem("followers of Asha", celebrity ? "10,000,000" : "Ben, Chen, Dia", "ref");
  s.step({
    title: "A worker looks up the followers",
    narrative: celebrity
      ? "A background worker picks up the event and asks who follows Asha. Asha is famous: **10 million** people."
      : "A background worker picks up the event and asks who follows Asha: **Ben, Chen and Dia**.",
    insight: "This happens in the background, so nobody is waiting on a loading screen.",
    code: "followers",
    active: ["queue", "fanout", "graph"],
    packet: { edge: "queue-fanout", label: "p101" },
    traffic: [
      { edge: "fanout-graph", label: "who follows Asha?", delay: 0.4 },
      { edge: "fanout-graph", label: celebrity ? "10 million!" : "3 people", tone: celebrity ? "warning" : "success", reverse: true, delay: 0.8 },
    ],
  });

  if (celebrity) {
    s.prop("queue", "waiting", "0").prop("fanout", "feeds updated", "0 · skipped", "warning");
    s.mem("p101 in feeds", "no: too many followers", "null");
    s.step({
      title: "Too many followers: don't copy",
      narrative: "Writing to 10 million lists for one post would keep the workers busy for minutes. For famous accounts, the worker **skips the copying**.",
      insight: "The post is already safe in the database, so readers can pick it up from there.",
      code: "celebrity",
      active: ["fanout"],
    });
  } else {
    if (crash) {
      s.patchInfra("fanout", { status: "down" });
      s.prop("feeds", "Ben", "p101, p100, p98", "success").prop("fanout", "feeds updated", "1 of 3", "danger");
      s.step({
        title: "The worker crashes halfway",
        narrative: "It adds p101 to Ben's list and then dies. Chen and Dia don't have the post yet.",
        insight: "The event isn't lost: Kafka only moves on once a worker says the job is **finished**.",
        code: "fanout",
        active: ["fanout", "feeds"],
        packet: { edge: "fanout-feeds", label: "Ben ← p101", tone: "warning" },
      });
      s.patchInfra("fanout", { status: "up" });
    }

    s.prop("queue", "waiting", "0").prop("fanout", "feeds updated", "3", "success");
    s.prop("feeds", "Ben", "p101, p100, p98", "success").prop("feeds", "Chen", "p101, p99", "success").prop("feeds", "Dia", "p101, p97", "success");
    s.mem("p101 in feeds", "Ben, Chen, Dia", "new");
    s.step({
      title: crash ? "A new worker starts the job again" : "Add the post to each follower's list",
      narrative: crash
        ? "Another worker gets the same event and adds p101 to **all three** lists. Ben's list already has it, so nothing changes there."
        : "The worker puts the id `p101` at the front of **each follower's list** in Redis. This is called **fan-out on write**.",
      insight: crash
        ? "Adding the same id twice has no effect, so repeating the job is always safe."
        : "Lists hold only ids, not photos or text, so millions of them fit in memory.",
      code: "fanout",
      active: ["fanout", "feeds"],
      packet: { edge: "fanout-feeds", label: "Ben ← p101", tone: "success" },
      traffic: [
        { edge: "fanout-feeds", label: "Chen ← p101", tone: "success", delay: 0.25 },
        { edge: "fanout-feeds", label: "Dia ← p101", tone: "success", delay: 0.5 },
      ],
    });
  }

  if (inactive) {
    s.prop("feeds", "Ben", "expired", "warning");
    s.mem("feed:ben", "gone: away for 30 days", "null");
    s.step({
      title: "Ben has been away for a month",
      narrative: "Redis only keeps lists for people who visit. Ben's list was removed long ago, so there's nothing to read.",
      insight: "Most accounts are inactive. Not storing their feeds saves a lot of memory.",
      code: "read",
      active: ["reader", "api", "feeds"],
      packet: { edge: "reader-api", label: "open feed" },
      traffic: [{ edge: "api-feeds", label: "no list", tone: "warning", reverse: true, delay: 0.6 }],
    });
    s.prop("feeds", "Ben", celebrity ? "p100, p98" : "p101, p100, p98", "success");
    s.mem("feed:ben", "rebuilt from the database", "new");
    s.metric("feed load time", "400 ms", { tone: "warning", bar: 0.6 });
    s.step({
      title: "Rebuild the list once",
      narrative: "The service builds Ben's feed the slow way, from the database, and saves the list. This one visit takes about **400 ms**.",
      insight: "The lists are only copies. Any of them can be rebuilt from posts and follows.",
      code: "rebuild",
      active: ["api", "posts", "feeds"],
      packet: { edge: "api-posts", label: "newest from 200 people" },
      traffic: [{ edge: "api-feeds", label: "save list", tone: "success", delay: 0.7 }],
    });
  }

  s.patchInfra("feeds", { load: 0.3 });
  s.mem("feed:ben", celebrity ? "p100, p98" : "p101, p100, p98", "ref");
  s.step({
    title: inactive ? "Next time, the list is ready" : "Ben opens the app",
    narrative: "The service reads Ben's list from Redis. It's **one quick read**, even though Ben follows 200 people.",
    insight: "The feed was put together before Ben asked for it.",
    code: "read",
    active: ["reader", "api", "feeds"],
    packet: { edge: "reader-api", label: "open feed" },
    traffic: [{ edge: "api-feeds", label: celebrity ? "p100, p98" : "p101, p100, p98", tone: "success", reverse: true, delay: 0.6 }],
  });

  if (celebrity) {
    s.mem("feed:ben", "p101 + p100, p98", "new");
    s.step({
      title: "Mix in the famous accounts",
      narrative: "Ben follows one famous account, Asha. The service fetches Asha's newest posts and **merges** them into the list.",
      insight: "People follow only a few celebrities, so this adds a read or two, and those posts are easy to cache.",
      code: "merge",
      active: ["api", "posts"],
      packet: { edge: "api-posts", label: "Asha's latest?" },
      traffic: [{ edge: "api-posts", label: "p101", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  s.prop("reader", "top of feed", "Beach day!", "success");
  s.metric("feed load time", celebrity ? "40 ms" : "30 ms", { tone: "success", bar: 0.06 });
  s.step({
    title: "Swap ids for real posts",
    narrative: `The list only has ids, so the service fetches those posts in **one query** and sends them back. Ben sees *Beach day!* in about **${celebrity ? 40 : 30} ms**.`,
    insight: "Text and like counts live in one place, so an edited or deleted post is right in every feed.",
    code: "hydrate",
    active: ["reader", "api", "posts"],
    packet: { edge: "api-posts", label: "posts by id", reverse: true, tone: "success" },
    traffic: [{ edge: "reader-api", label: "Beach day!", tone: "success", reverse: true, delay: 0.6 }],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("author", 0, 0, { caption: "author", title: "Asha", icon: "phone", props: [{ key: "followers", value: "3" }] });
  s.infra("reader", 0, 0, { caption: "follower", title: "Ben", icon: "phone", props: [{ key: "top of feed", value: "—" }] });
  s.infra("api", 0, 0, { caption: "app server", title: "Feed service", icon: "server", status: "up", load: 0.1 });
  s.infra("posts", 0, 0, {
    caption: "posts + follows",
    title: "Database",
    icon: "database",
    status: "up",
    props: [
      { key: "newest", value: "p100" },
      { key: "rows read per feed", value: "0" },
    ],
    load: 0.1,
  });
  s.edge("author-api", "author", "api", { label: "post" });
  s.edge("reader-api", "reader", "api", { label: "open feed" });
  s.edge("api-posts", "api", "posts", { label: "big query", variant: "chaos" });
  s.metric("feed load time", "—").metric("db load", "low", { tone: "success", bar: 0.1 });

  s.prop("posts", "newest", "p101", "accent");
  s.step({
    title: "Posting is easy",
    narrative: "Asha posts a photo and the server saves one row. Nothing else happens.",
    insight: "Writing is cheap here because all the work is left for the readers.",
    code: "post",
    active: ["author", "api", "posts"],
    packet: { edge: "author-api", label: "Beach day!" },
    traffic: [{ edge: "api-posts", label: "INSERT p101", delay: 0.5 }],
  });

  s.prop("posts", "rows read per feed", "10,000", "warning").patchInfra("posts", { load: 0.4 });
  s.metric("feed load time", "400 ms", { tone: "warning", bar: 0.4 }).metric("db load", "medium", { tone: "warning", bar: 0.4 });
  s.step({
    title: "Opening the feed is hard",
    narrative: "Ben follows **200 people**. The database collects recent posts from all 200, sorts them and keeps the newest 20.",
    insight: "It reads about 10,000 rows to show 20.",
    code: "query",
    active: ["reader", "api", "posts"],
    packet: { edge: "reader-api", label: "open feed" },
    traffic: [{ edge: "api-posts", label: "200 people's posts", tone: "warning", delay: 0.5 }],
  });

  s.prop("reader", "top of feed", "Beach day!");
  s.step({
    title: "Pull to refresh: all of it again",
    narrative: "Ben pulls to refresh. Nothing is new, but the database does **the same work again**.",
    insight: "Nothing was remembered from a second ago.",
    code: "refresh",
    active: ["reader", "api", "posts"],
    packet: { edge: "reader-api", label: "refresh" },
    traffic: [{ edge: "api-posts", label: "same query", tone: "warning", delay: 0.5 }],
  });

  s.patchInfra("posts", { status: "busy", load: 1 });
  s.metric("feed load time", "10 s", { tone: "danger", bar: 1 }).metric("db load", "overloaded", { tone: "danger", bar: 1 });
  s.mem("database", "every query is waiting", "error");
  s.step({
    title: "Evening rush",
    narrative: "At 8 pm, thousands of people open the app at once, and each one starts that big query. Feeds take **10 seconds** or never load.",
    insight: "The heaviest query is also the most common one. That's the thing to redesign.",
    code: "rush",
    active: ["reader", "api", "posts"],
    packet: { edge: "api-posts", label: "big query", tone: "danger" },
    traffic: [
      { edge: "api-posts", label: "big query", tone: "danger", delay: 0.2 },
      { edge: "api-posts", label: "big query", tone: "danger", delay: 0.4 },
      { edge: "reader-api", label: "timeout", tone: "danger", reverse: true, delay: 0.8 },
    ],
  });
  return s.steps;
}

export const newsFeed: PatternDefinition = {
  id: "newsFeed",
  name: "Design a News Feed",
  category: "caseStudies",
  tagline: "Twitter / Instagram: build feeds before they're opened",
  intent: "Show each person the newest posts from everyone they follow, quickly, even at rush hour.",
  controls: [
    { type: "toggle", key: "celebrity", label: "10M followers", icon: "sparkles" },
    { type: "toggle", key: "crash", label: "Worker crashes", icon: "power" },
    { type: "toggle", key: "inactive", label: "Ben was away", icon: "timer" },
  ],
  defaultConfig: { celebrity: false, crash: false, inactive: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 25], [8, 65], [32, 45], [58, 12], [58, 50], [82, 30], [82, 78]],
    edges: [[0, 2], [1, 2], [2, 3], [2, 4], [4, 5], [2, 6]],
  },
  snippets: () => import("./snippets/newsFeed"),
  anti: {
    title: "Build the feed on every open",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "The interviewer asks for **Twitter, Instagram or a Facebook feed**, or any *newest from people I follow* list.",
      "A personal list is **read far more often** than it changes.",
      "It's fine if a new post shows up a few seconds late.",
    ],
    avoidWhen: [
      "The app is small: one indexed query over follows and posts is simple and fast enough.",
      "Everyone sees the **same** list (a news homepage): cache that one page instead.",
      "Most accounts have huge audiences: copying every post to every follower costs more than it saves.",
    ],
    related: [
      { id: "observer", note: "Fan-out on write is Observer at a huge scale: one post, many followers told about it." },
      { id: "cqrs", note: "Posts are the write side, ready-made feeds are the read side." },
      { id: "pubSub", note: "The queue lets posting finish before any feed is updated." },
      { id: "cacheAside", note: "Missing feeds are rebuilt from the database, just like a cache miss." },
    ],
  },
  interview: {
    pitch:
      "Feeds are read about 100 times more than they're written, so I'd build them **when someone posts**. The post is saved, an event goes to a queue, and workers add its id to each follower's list in **Redis**. Opening the app is one list read plus one fetch of the posts. For **celebrities** I'd skip the copying and merge their posts in when the feed is read. That hybrid is the key point of this question.",
    followUps: [
      {
        level: "beginner",
        q: "What does \"fan-out\" mean here?",
        a: "One post is copied to **many** feeds. If Asha has 200 followers, her post's id is added to 200 lists. Doing this when she posts is *fan-out on write*. Collecting the posts when someone opens the app is *fan-out on read*.",
      },
      {
        level: "beginner",
        q: "Why store only post ids in a feed, and not the whole post?",
        a: "It saves space, because one post may be in thousands of feeds. It also makes edits easy: you change the post in one place, and every feed shows the new text.",
      },
      {
        level: "experienced",
        q: "How do you load the next page?",
        a: "Use a **cursor**: *20 posts older than p101*. Page numbers break when new posts arrive at the top, and you'd see duplicates.",
      },
      {
        level: "experienced",
        q: "What happens when a post is deleted or edited?",
        a: "Feeds only store ids. Edits show up right away because the text is fetched when the feed is read. Deleted posts simply aren't found, so they're skipped.",
      },
      {
        level: "senior",
        q: "What about someone with 10 million followers?",
        a: "Don't fan out. Mark accounts above a limit (say 100,000 followers) as *celebrity* and merge their recent posts at read time. Their posts are read by millions, so they're nearly always in cache.",
      },
      {
        level: "senior",
        q: "What if Redis loses the feeds?",
        a: "They're copies. Rebuild each one from posts and follows when that person next opens the app. Limit how many rebuild at once so the database isn't flooded.",
      },
    ],
    tradeoffs: [
      "Fan-out on write: fast reads, but many writes and more memory. Fan-out on read: the opposite.",
      "The hybrid handles celebrities well, at the price of two code paths.",
      "Posts appear a few seconds late in some feeds (eventual consistency), which people rarely notice.",
    ],
    numbers: [
      "200 posts/s × 200 followers on average = 40,000 list writes/s",
      "800 ids per feed × 8 bytes ≈ 6 KB of ids per user (more with Redis overhead)",
      "10 million followers at 100,000 writes/s = 100 s for a single post",
    ],
  },
  refactor: [
    {
      title: "Give everyone a ready-made feed",
      narrative: "Keep a short list of post ids per person in Redis. Opening the app reads that list instead of running the big query.",
      insight: "Fixes slow reads: 10,000 rows become one list.",
      code: "read",
      add: ["feeds", "posts"],
      wire: ["api-feeds", "api-posts"],
    },
    {
      title: "Fill the lists in the background",
      narrative: "Posting puts an event on a queue, and workers add the post to each follower's list.",
      insight: "Fixes slow posting: the author never waits for the followers' lists to be updated.",
      code: "fanout",
      add: ["queue", "fanout"],
      wire: ["api-queue", "queue-fanout", "fanout-feeds"],
    },
    {
      title: "Give follows their own store",
      narrative: "Workers ask *who follows Asha?* for every post, so that data moves to its own database.",
      insight: "Heavy lookups by the workers no longer slow down people reading posts.",
      code: "followers",
      add: ["graph"],
      wire: ["fanout-graph"],
    },
    {
      title: "Treat celebrities differently",
      narrative: "Above a follower limit, skip the copying and merge those posts in when the feed is read. Turn on **10M followers** to see it.",
      insight: "Copy for the many normal accounts, look up for the few famous ones.",
      code: "merge",
    },
  ],
};
