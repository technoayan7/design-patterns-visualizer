import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const DOCS = ["small", "large"] as const;
type Doc = (typeof DOCS)[number];

/** A font object carries its glyph shapes, so it's big; a letter is just a char + a position. */
const FONT_KB = 2;
const LETTER_B = 8;

function sizes(doc: Doc) {
  const letters = doc === "small" ? 1_000 : 100_000;
  const sharedKb = 2 * FONT_KB + (letters * LETTER_B) / 1000;
  const copiesMb = (letters * FONT_KB) / 1000;
  return {
    letters,
    count: letters.toLocaleString("en-US"),
    shared: sharedKb >= 1000 ? `${(sharedKb / 1000).toFixed(1)} MB` : `${Math.round(sharedKb)} KB`,
    copies: `${copiesMb} MB`,
  };
}

function build(config: PatternConfig): SimStep[] {
  const doc = readString(config, "doc", DOCS, "small");
  const z = sizes(doc);
  const s = new Scene();

  s.uml("editor", 0, 0, {
    title: "TextEditor",
    stereotype: "client",
    icon: "code",
    props: [{ key: "typed", value: "—" }],
    methods: ["type()"],
  });
  s.uml("factory", 0, 0, {
    title: "FontFactory",
    stereotype: "class",
    icon: "factory",
    note: "keeps one Font per style",
    props: [{ key: "fonts", value: "{}" }],
    methods: ["get()"],
  });
  s.uml("bold", 0, 0, {
    title: "ArialBold",
    stereotype: "class",
    icon: "layers",
    ghost: true,
    note: "Font · shared, read-only",
    props: [
      { key: "style", value: "Arial 12 bold" },
      { key: "size", value: `${FONT_KB} KB` },
    ],
  });
  s.uml("regular", 0, 0, {
    title: "ArialRegular",
    stereotype: "class",
    icon: "layers",
    ghost: true,
    note: "Font · shared, read-only",
    props: [
      { key: "style", value: "Arial 12" },
      { key: "size", value: `${FONT_KB} KB` },
    ],
  });
  s.uml("letter", 0, 0, {
    title: "Letter",
    stereotype: "class",
    icon: "box",
    note: `${LETTER_B} bytes each`,
    props: [
      { key: "ch", value: "—" },
      { key: "position", value: "—" },
      { key: "count", value: "0" },
    ],
  });
  s.edge("editor-factory", "editor", "factory", { label: "get()" });
  s.edge("editor-letter", "editor", "letter", { variant: "compose" });

  s.mem("factory.fonts", "{}", "new");
  s.step({
    title: "The editor opens with a FontFactory",
    narrative: "Before any typing, the editor creates one `FontFactory`. Its box of fonts is empty.",
    insight: "The factory's job: never make the same font twice.",
    code: "factory",
    active: ["editor", "factory"],
  });

  s.prop("editor", "typed", "H");
  s.step({
    title: "Type a bold 'H'",
    narrative: "The first letter is a bold **H**. The editor asks `factory.get(\"Arial\", 12, bold)`.",
    insight: "Letters never build fonts themselves; they always ask the factory.",
    code: "get",
    active: ["editor", "factory"],
    packet: { edge: "editor-factory", label: "get(Arial 12 bold)" },
    calls: { editor: "type()", factory: "get()" },
  });

  s.patch("bold", { ghost: false });
  s.edge("factory-bold", "factory", "bold", { variant: "compose" });
  s.prop("factory", "fonts", "{Arial 12 bold}", "success");
  s.mem("factory.fonts", "1 font", "value");
  s.step({
    title: "Not in the box yet: make it once",
    narrative: "There's no Arial 12 bold yet, so the factory creates **one** and keeps it.",
    insight: "The heavy object is created the first time it's needed, and only then.",
    code: "reuse",
    active: ["factory", "bold"],
    packet: { edge: "factory-bold", label: "new Font", tone: "success" },
    calls: { factory: "get()" },
  });

  s.edge("letter-bold", "letter", "bold", { label: "font" });
  s.prop("letter", "ch", "H").prop("letter", "position", "0").prop("letter", "count", "1");
  s.mem("letters", "1", "value");
  s.step({
    title: "The letter stores only 'H' and 0",
    narrative: "`new Letter('H', 0, font)`: the letter keeps its character and position, and just *points* at the shared font.",
    insight: "What changes per letter stays in the letter; what's the same is shared.",
    code: "store",
    active: ["editor", "letter", "bold"],
    packet: { edge: "editor-letter", label: "Letter(H, 0)" },
    calls: { editor: "type()" },
  });

  s.patch("regular", { ghost: false });
  s.edge("factory-regular", "factory", "regular", { variant: "compose" });
  s.edge("letter-regular", "letter", "regular", { label: "font" });
  s.prop("factory", "fonts", "{Arial 12 bold, Arial 12}", "success");
  s.prop("editor", "typed", "He");
  s.prop("letter", "ch", "e").prop("letter", "position", "1").prop("letter", "count", "2");
  s.mem("factory.fonts", "2 fonts", "value").mem("letters", "2");
  s.step({
    title: "Type a normal 'e': second font",
    narrative: "Plain Arial 12 isn't in the box either, so the factory makes it once too.",
    insight: "A document needs only a handful of styles, however long it gets.",
    code: "reuse",
    active: ["editor", "factory", "regular"],
    packet: { edge: "factory-regular", label: "new Font", tone: "success" },
    calls: { editor: "type()", factory: "get()" },
  });

  s.prop("editor", "typed", "Hel");
  s.prop("letter", "ch", "l").prop("letter", "position", "2").prop("letter", "count", "3");
  s.mem("letters", "3");
  s.step({
    title: "Type 'l': same font, handed back",
    narrative: "Arial 12 is already in the box. The factory returns **the same object**: nothing new is created.",
    insight: "`letters[1].font == letters[2].font` is true: one font, many letters.",
    code: "reuse",
    active: ["factory", "regular", "letter"],
    packet: { edge: "factory-regular", label: "same Font", tone: "success", reverse: true },
    calls: { factory: "get()" },
  });

  s.prop("editor", "typed", `${z.count} letters`, "success");
  s.prop("letter", "count", z.count, "success");
  s.prop("factory", "fonts", "still 2", "success");
  s.mem("letters", z.count, "value");
  s.step({
    title: `Keep typing: ${z.count} letters`,
    narrative: `The loop runs for the whole document. Every letter asks the factory, and every answer is one of the same **2** fonts.`,
    insight: "Switch *Document* size: the font count never moves.",
    code: "loop",
    active: ["editor", "factory", "letter"],
    packet: { edge: "editor-letter", label: `${z.count} × Letter` },
    calls: { editor: "type()", factory: "get()" },
  });

  s.mem("memory (shared fonts)", z.shared, "new");
  s.mem("memory (a font per letter)", z.copies, "error");
  s.step({
    title: `${z.shared} instead of ${z.copies}`,
    narrative: `2 fonts × ${FONT_KB} KB plus ${z.count} tiny letters = **${z.shared}**. Giving every letter its own font would need about **${z.copies}**.`,
    insight: "Share the big, identical part; keep only the small, unique part per object.",
    code: "result",
    active: ["factory", "bold", "regular", "letter"],
  });

  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const doc = readString(config, "doc", DOCS, "small");
  const z = sizes(doc);
  const s = new Scene();
  s.uml("editor", 0, 0, {
    title: "TextEditor",
    stereotype: "god",
    icon: "code",
    tone: "danger",
    note: "makes a font for every letter",
    props: [{ key: "typed", value: "—" }],
    methods: ["type()"],
  });
  s.uml("letter", 0, 0, {
    title: "Letter",
    stereotype: "class",
    icon: "box",
    note: "char + position + its own Font",
    props: [{ key: "count", value: "0" }],
  });
  const copy = (id: string, title: string, style: string) =>
    s.uml(id, 0, 0, {
      title,
      stereotype: "class",
      icon: "layers",
      ghost: true,
      tone: "danger",
      props: [
        { key: "style", value: style },
        { key: "size", value: `${FONT_KB} KB` },
      ],
    });
  copy("font1", "FontCopy1", "Arial 12 bold");
  copy("font2", "FontCopy2", "Arial 12");
  copy("font3", "FontCopy3", "Arial 12");
  s.edge("editor-letter", "editor", "letter", { variant: "compose" });
  s.edge("a-ed-f1", "editor", "font1", { variant: "chaos", label: "new Font()" });
  s.edge("a-ed-f2", "editor", "font2", { variant: "chaos", label: "new Font()" });
  s.edge("a-ed-f3", "editor", "font3", { variant: "chaos", label: "new Font()" });

  s.mem("fonts made", "0", "value");
  s.step({
    title: "An empty document",
    narrative: "No factory. The plan: every letter gets its own `Font` object.",
    insight: "Simple to write, and fine for three letters.",
    code: "a-doc",
    active: ["editor", "letter"],
  });

  s.patch("font1", { ghost: false });
  s.prop("editor", "typed", "H").prop("letter", "count", "1");
  s.mem("fonts made", "1");
  s.step({
    title: "'H' gets a brand-new font",
    narrative: `\`new Font("Arial", 12, bold)\`: ${FONT_KB} KB of glyph shapes, for one letter.`,
    insight: "The font is the heavy part, and it's being rebuilt every time.",
    code: "new-font",
    active: ["editor", "font1"],
    packet: { edge: "a-ed-f1", label: "new Font()", tone: "warning" },
    calls: { editor: "type()" },
  });

  s.patch("font2", { ghost: false });
  s.patch("font3", { ghost: false });
  s.prop("editor", "typed", "Hel").prop("letter", "count", "3");
  s.mem("fonts made", "3", "error");
  s.step({
    title: "'e' and 'l' get two more",
    narrative: "FontCopy2 and FontCopy3 are both plain Arial 12: identical twins taking twice the space.",
    insight: "Identical data, stored again and again.",
    code: "new-font",
    active: ["editor", "font2", "font3"],
    packet: { edge: "a-ed-f3", label: "new Font()", tone: "danger" },
    calls: { editor: "type()" },
  });

  s.mem("same font?", "false", "error");
  s.step({
    title: "Same style, not the same font",
    narrative: "`letters[1].font == letters[2].font` is **false**: two separate copies of the exact same style.",
    insight: "Nothing is shared, so memory grows with every key you press.",
    code: "a-same",
    active: ["font2", "font3"],
  });

  s.prop("letter", "count", z.count, "danger");
  s.prop("editor", "typed", `${z.count} letters`, "danger");
  s.mem("fonts made", z.count, "error");
  s.mem("memory", `${z.copies} (shared: ${z.shared})`, "error");
  s.step({
    title: `${z.count} letters = ${z.count} fonts`,
    narrative: `The whole document needs about **${z.copies}** just for fonts. ${doc === "large" ? "The editor stutters and slows to a crawl." : "Try the novel-size document to watch it explode."}`,
    insight: "When thousands of objects repeat the same heavy data, share it instead of copying it.",
    code: "a-count",
    active: ["editor", "letter", "font1", "font2", "font3"],
  });
  return s.steps;
}

export const flyweight: PatternDefinition = {
  id: "flyweight",
  name: "Flyweight",
  category: "structural",
  tagline: "Thousands of letters, two shared fonts",
  intent: "When thousands of objects repeat the same heavy data, keep one shared copy of it and let each object store only what's unique to it.",
  defaultConfig: { doc: "small" },
  controls: [
    {
      type: "select",
      key: "doc",
      label: "Document",
      options: [
        { value: "small", label: "Short note (1,000 letters)", icon: "minimize" },
        { value: "large", label: "Novel (100,000 letters)", icon: "layers" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 30], [40, 14], [76, 8], [76, 40], [40, 54]],
    edges: [[0, 1], [0, 4], [1, 2], [1, 3], [4, 3]],
  },
  snippets: () => import("./snippets/flyweight"),
  anti: {
    title: "Every letter gets its own font",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "You have a huge number of similar objects (letters, map pins, trees in a game) and memory is getting tight.",
      "Most of each object's data is the same as many others' and never changes (font, icon, colour).",
      "The small unique part (position, character) can live in the object or be passed in.",
    ],
    avoidWhen: [
      "You only have a few hundred objects: the saving is too small to matter.",
      "The shared part needs to change per object; shared data must stay read-only.",
      "The lookup key is costly to build; the bookkeeping can cost more than it saves.",
    ],
    related: [
      { id: "factory", note: "The FontFactory is a Factory that also remembers what it has already built." },
      { id: "singleton", note: "Singleton keeps one object of a class; Flyweight keeps one object per distinct style." },
      { id: "composite", note: "Leaves in a big Composite tree (like letters in a document) are often Flyweights." },
    ],
  },
  interview: {
    pitch:
      "Flyweight saves memory by **sharing the parts that are the same**. A long document has thousands of letters but only a few fonts. So a `FontFactory` keeps one `Font` object per style, and each letter stores only its character, its position and a link to the shared font. The rule is that shared objects must **never change**.",
    followUps: [
      {
        level: "beginner",
        q: "Which data is shared, and which isn't?",
        a: "Shared: what many letters have in common, like *Arial, 12, bold*. Not shared: what's special for one letter, like *H at position 0*. The books call these **intrinsic** (shared) and **extrinsic** (not shared) state.",
      },
      {
        level: "beginner",
        q: "What does the factory do?",
        a: "It keeps a box of fonts already made. Ask for Arial 12 bold, and it gives you the one in the box. It makes a new one only if it isn't there yet.",
      },
      {
        level: "experienced",
        q: "Why must the shared object be immutable?",
        a: "Because everyone points at the same one. If you make one letter red by changing its font, every letter with that font turns red. To change a letter, point it at a **different** font.",
      },
      {
        level: "experienced",
        q: "Flyweight vs cache vs object pool?",
        a: "A **flyweight** is shared by many users **at the same time** and is read-only. A **pool** lends an object to **one** user at a time, then takes it back, like a database connection. A **cache** keeps results to save time and may throw them away.",
      },
      {
        level: "senior",
        q: "How do you know it's worth doing?",
        a: "Do the sum first. Bytes saved ≈ (number of objects − number of styles) × size of the shared part. Then check with a memory profiler. A few hundred objects save nothing useful. It's worth it with hundreds of thousands of objects and only a few styles.",
      },
      {
        level: "senior",
        q: "What can go wrong with the factory in a long-running server?",
        a: "It can become a **memory leak**. If the key includes something users type, the box grows forever. Limit its size or use **weak references**, so unused entries can be cleaned up. Many threads use it too, so the \"look, then add\" step must be **atomic**.",
      },
    ],
    tradeoffs: [
      "Much less memory, but one extra lookup each time you create an object.",
      "Shared parts must be read-only, which limits what you can customise.",
      "The code is a little harder to read, so don't use it for small numbers of objects.",
    ],
  },
  refactor: [
    {
      title: "Add a FontFactory",
      narrative: "Instead of `new Font(...)`, the editor calls `factory.get(...)`. At first the factory still makes a new font each time.",
      insight: "Route every creation through one place first; sharing comes next.",
      code: "factory",
      add: ["factory"],
      wire: ["editor-factory"],
    },
    {
      title: "Keep one ArialBold",
      narrative: "The factory remembers fonts by style. The first bold request creates ArialBold; every later one gets the same object.",
      insight: "Same style in, same object out.",
      code: "reuse",
      cut: ["font1"],
      add: ["bold"],
      wire: ["factory-bold", "letter-bold"],
    },
    {
      title: "Keep one ArialRegular",
      narrative: "FontCopy2 and FontCopy3 were identical, so they collapse into one shared ArialRegular.",
      insight: "Thousands of copies become one.",
      code: "get",
      cut: ["font2", "font3"],
      add: ["regular"],
      wire: ["factory-regular", "letter-regular"],
    },
    {
      title: "Letters keep only char and position",
      narrative: "A `Letter` now holds its character, its position, and a pointer to a shared font: a few bytes each.",
      insight: "Split *what's unique* (stored per letter) from *what's shared* (stored once).",
      code: "letter",
      add: ["letter", "editor"],
    },
  ],
};
