import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const MODES = ["normal", "shuffle"] as const;
type Mode = (typeof MODES)[number];

const SONGS = ["Morning Raga", "Road Trip", "Rainy Day", "Lullaby"];
const ORDER: Record<Mode, number[]> = { normal: [0, 1, 2, 3], shuffle: [2, 0, 3, 1] };
const METHOD: Record<Mode, string> = { normal: "inOrder()", shuffle: "shuffled()" };

function build(config: PatternConfig): SimStep[] {
  const mode = readString(config, "mode", MODES, "normal");
  const order = ORDER[mode];
  const s = new Scene();

  s.uml("player", 0, 0, { title: "MusicPlayer", stereotype: "client", icon: "radio", props: [{ key: "now playing", value: "—" }], methods: ["play()"] });
  s.uml("playlist", 0, 0, {
    title: "Playlist",
    stereotype: "class",
    icon: "layers",
    props: [{ key: "songs", value: `${SONGS.length} (private)`, tone: "warning" }],
    methods: ["inOrder()", "shuffled()"],
  });
  s.mem("playlist.songs", `[${SONGS.join(", ")}]`, "value");
  s.step({
    title: "The playlist keeps its songs to itself",
    narrative: "`Playlist` stores 4 songs in a **private** array. The player can't see how they're stored — an array today, maybe loaded from the internet tomorrow.",
    insight: "Hiding the storage is what lets it change later.",
    code: "store",
    active: ["playlist"],
  });

  s.edge("player-playlist", "player", "playlist", { label: "asks" });
  s.step({
    title: `Player asks for ${mode === "normal" ? "songs in order" : "a shuffled order"}`,
    narrative: `The player calls \`playlist.${METHOD[mode]}\`. It asks for *a way to walk the songs*, not for the songs themselves.`,
    insight: "The player asks a question; the playlist decides how to answer it.",
    code: `ask-${mode}`,
    active: ["player", "playlist"],
    packet: { edge: "player-playlist", label: METHOD[mode] },
    calls: { player: "play()", playlist: METHOD[mode] },
  });

  s.uml("iter", 0, 0, {
    title: "SongIterator",
    stereotype: "class",
    icon: "activity",
    props: [
      { key: "order", value: `[${order.join(", ")}]` },
      { key: "pos", value: "0" },
    ],
    methods: ["hasNext()", "next()"],
  });
  s.edge("playlist-iter", "playlist", "iter", { label: "creates", variant: "compose" });
  s.mem("iterator", `SongIterator{ order: [${order.join(", ")}], pos: 0 }`, "new");
  s.step({
    title: "The playlist hands back a SongIterator",
    narrative: `A \`SongIterator\` is a bookmark: it remembers the play order **[${order.join(", ")}]** and where we are (\`pos = 0\`).`,
    insight: mode === "shuffle" ? "Shuffle is just a different iterator — the player code stays the same." : "Normal or shuffle, the player always gets the same kind of object.",
    code: mode,
    active: ["playlist", "iter"],
    packet: { edge: "playlist-iter", label: "new SongIterator" },
    calls: { playlist: METHOD[mode] },
  });

  s.edge("player-iter", "player", "iter", { label: "next()" });
  order.forEach((songIndex, i) => {
    const song = SONGS[songIndex];
    s.prop("iter", "pos", i + 1);
    s.prop("player", "now playing", song, "success");
    s.mem("played", order.slice(0, i + 1).map((k) => SONGS[k]).join(" → "), "value");
    s.step({
      title: `next() → ${song}`,
      narrative:
        i === 0
          ? `The player asks \`hasNext()\` — yes — then \`next()\`, and gets **${song}**. It never touches an index or the array.`
          : `Same two calls again: \`hasNext()\` is true, \`next()\` gives **${song}**. The bookmark moves to \`pos = ${i + 1}\`.`,
      insight: i === 0 ? "The player only knows two questions: *is there more?* and *what's next?*" : "The iterator keeps the place, so the player stays simple.",
      code: i === 0 ? "next" : "play",
      active: ["player", "iter"],
      packet: { edge: "player-iter", label: song, tone: "success", reverse: true },
      calls: { player: "play()", iter: "next()" },
    });
  });

  s.prop("player", "now playing", "end of playlist");
  s.prop("iter", "hasNext", "false", "warning");
  s.step({
    title: "hasNext() is false — playlist done",
    narrative: `After ${order.length} songs the iterator says *no more*, and the loop ends. ${mode === "normal" ? "Switch to **Shuffle** above" : "Switch back to **Normal** above"} — the player's loop doesn't change at all.`,
    insight: "Many ways to walk the same songs, one simple loop in the player.",
    code: "has-next",
    active: ["player", "iter"],
    packet: { edge: "player-iter", label: "hasNext() = false", tone: "warning", reverse: true },
    calls: { iter: "hasNext()" },
  });
  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const mode = readString(config, "mode", MODES, "normal");
  const order = ORDER[mode];
  const s = new Scene();
  s.uml("player", 0, 0, {
    title: "MusicPlayer",
    stereotype: "god",
    icon: "radio",
    tone: "danger",
    note: "knows the playlist's insides",
    props: [{ key: "shuffle order", value: `[${order.join(", ")}]`, tone: "warning" }, { key: "now playing", value: "—" }],
    methods: ["play()"],
  });
  s.uml("playlist", 0, 0, {
    title: "Playlist",
    stereotype: "class",
    icon: "layers",
    props: [{ key: "songs", value: "public String[]", tone: "danger" }],
  });
  s.edge("reach", "player", "playlist", { variant: "chaos", label: "songs[i]" });
  s.mem("playlist.songs", "public array — anyone can touch it", "error");
  s.step({
    title: "The songs array is public",
    narrative: "`Playlist` just exposes its `songs` array. The player reads it directly.",
    insight: "Every reader now depends on *how* the songs are stored.",
    code: "public",
    active: ["playlist"],
  });
  s.step({
    title: "The player builds its own order",
    narrative: `${mode === "shuffle" ? "For shuffle the" : "The"} player itself decides the order **[${order.join(", ")}]** — shuffle logic lives in the player.`,
    insight: "Every screen that plays music must copy this logic.",
    code: "order",
    active: ["player"],
    calls: { player: "play()" },
  });
  s.prop("player", "now playing", SONGS[order[0]], "warning");
  s.step({
    title: `songs[${order[0]}] → ${SONGS[order[0]]}`,
    narrative: "It loops with an index and grabs `playlist.songs[i]` straight from the array.",
    insight: "The player is reaching into another object's pocket.",
    code: "index",
    active: ["player", "playlist"],
    packet: { edge: "reach", label: `songs[${order[0]}]`, tone: "danger" },
    calls: { player: "play()" },
  });
  s.uml("cloud", 0, 0, {
    title: "CloudLibrary",
    stereotype: "external",
    icon: "globe",
    ghost: true,
    tone: "danger",
    props: [{ key: "songs", value: "loaded later", tone: "danger" }],
  });
  s.edge("playlist-cloud", "playlist", "cloud", { variant: "chaos", label: "load()" });
  s.prop("playlist", "songs", "List, loaded on demand", "danger");
  s.mem("player", "songs[i] no longer compiles", "error");
  s.step({
    title: "The playlist changes how it stores songs — the player breaks",
    narrative: "Songs now load from the cloud one by one, so there's no array any more. Every `songs[i]` in the player stops working.",
    insight: "With an iterator, only the iterator would change; the player keeps calling `next()`.",
    code: "broken",
    active: ["player", "playlist", "cloud"],
    packet: { edge: "reach", label: "songs[i] ✗", tone: "danger" },
  });
  return s.steps;
}

export const iterator: PatternDefinition = {
  id: "iterator",
  name: "Iterator",
  category: "behavioral",
  tagline: "A music player walking a playlist with next()",
  intent: "Give a way to go through a collection one item at a time — `hasNext()`, `next()` — without showing how the collection is stored inside.",
  defaultConfig: { mode: "normal" },
  controls: [
    {
      type: "select",
      key: "mode",
      label: "Play mode",
      options: [
        { value: "normal", label: "Normal", icon: "radio" },
        { value: "shuffle", label: "Shuffle", icon: "sparkles" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[12, 50], [50, 22], [88, 50]],
    edges: [[0, 1], [1, 2], [0, 2]],
  },
  snippets: () => import("./snippets/iterator"),
  anti: {
    title: "Player reaches into the songs array",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Code should walk through items without knowing how they're stored (list, tree, or loaded page by page like a social media feed).",
      "You want several ways to walk the same items: in order, shuffled, backwards.",
      "Items should be fetched only when needed, one at a time.",
    ],
    avoidWhen: [
      "Your language's normal `for` loop over a list already does the job — use it.",
      "You need to jump to any item by number often; an index is simpler there.",
      "The collection changes while you walk it — the iterator may skip or repeat items unless you plan for it.",
    ],
    related: [
      { id: "composite", note: "Iterators are a handy way to walk every item in a Composite tree." },
      { id: "factory", note: "`inOrder()` and `shuffled()` are little factory methods that pick which iterator to create." },
      { id: "visitor", note: "Iterator *walks* the items; Visitor decides *what to do* with each one." },
    ],
  },
  interview: {
    pitch:
      "Iterator lets you go through a collection **one item at a time** without knowing how it's stored. The music player only calls `hasNext()` and `next()`. `Playlist` can keep songs in an array today and load them from the internet tomorrow. Shuffle is just another iterator, so the player's loop never changes.",
    followUps: [
      {
        level: "beginner",
        q: "What do `hasNext()` and `next()` do?",
        a: "`hasNext()` asks *is there another song?* `next()` gives you that song and moves one step forward. You repeat this until there are none left.",
      },
      {
        level: "beginner",
        q: "Isn't this just a `for` loop?",
        a: "A `for each` loop uses an iterator behind the scenes. Java, Python, C++, Rust and others all work this way. You write your own only when you have a special collection or a special order.",
      },
      {
        level: "experienced",
        q: "What happens if the list changes while you're walking through it?",
        a: "You may skip or repeat items. Java often stops with a `ConcurrentModificationException`. Fix it by collecting the changes and applying them **after** the loop, by using the iterator's own `remove()`, or by walking over a **copy**.",
      },
      {
        level: "experienced",
        q: "What is a lazy iterator, and why is it useful?",
        a: "It gets each item **only when you ask**. So you can read a 10 GB file line by line with little memory, or stop early. In Python, a function with `yield` does this. Remember that the work happens later, so errors also show up later.",
      },
      {
        level: "senior",
        q: "How do you iterate over millions of rows through an API?",
        a: "In pages, with a **cursor**: *give me 100 items after id 5000*. Page numbers get slow far into the list and can skip or repeat items when new rows arrive. Keep the cursor **opaque** (a token clients don't read), so you can change how it works later.",
      },
      {
        level: "senior",
        q: "The producer is faster than the consumer. How does an iterator help?",
        a: "An iterator is **pull**: the consumer asks for the next item when it's ready, so it can't be flooded. With **push**, the producer decides, so you need **backpressure**, which is a way to say *slow down*. That's why Kafka consumers pull messages.",
      },
    ],
    tradeoffs: [
      "The way items are stored stays private, but you can't jump straight to item 500.",
      "Lazy loading saves memory, but errors and waiting move into the middle of your loop.",
      "If the language's own loop does the job, don't write your own iterator.",
    ],
  },
  refactor: [
    {
      title: "Make the songs private",
      narrative: "Hide the `songs` array inside `Playlist`. The player can no longer write `songs[i]`.",
      insight: "Once storage is hidden, it's free to change.",
      code: "store",
      cut: ["reach"],
      add: ["playlist"],
    },
    {
      title: "Add a `SongIterator`",
      narrative: "The playlist hands out a `SongIterator` that remembers the order and the current position.",
      insight: "The bookmark moves out of the player and into its own object.",
      code: "next",
      add: ["iter"],
      wire: ["playlist-iter"],
    },
    {
      title: "The player just calls `next()`",
      narrative: "The player asks the playlist for an iterator, then loops `while (hasNext()) next()`. No indexes, no shuffle logic.",
      insight: "The player is now tiny and works with any kind of playlist.",
      code: "play",
      add: ["player"],
      wire: ["player-playlist", "player-iter"],
    },
    {
      title: "Cloud songs no longer hurt",
      narrative: "If songs later load from the cloud, only the iterator changes. Shuffle is just another iterator from `shuffled()`.",
      insight: "Changes stay inside the playlist, where they belong.",
      code: "shuffle",
      cut: ["cloud"],
    },
  ],
};
