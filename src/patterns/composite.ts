import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const CAT = 2;
const BEACH = 3;
const VIDEO = 10;
const TRIP = BEACH + VIDEO;

function addFiles(s: Scene, tone?: "danger"): void {
  s.uml("cat", 0, 0, {
    title: "CatPhoto",
    stereotype: "class",
    icon: "box",
    note: tone ? "File" : "File · implements Item",
    props: [
      { key: "name", value: "cat.jpg" },
      { key: "size", value: `${CAT} MB` },
    ],
    methods: ["size()"],
  });
  s.uml("beach", 0, 0, {
    title: "BeachPhoto",
    stereotype: "class",
    icon: "box",
    note: tone ? "File" : "File · implements Item",
    props: [
      { key: "name", value: "beach.jpg" },
      { key: "size", value: `${BEACH} MB` },
    ],
    methods: ["size()"],
  });
  s.uml("video", 0, 0, {
    title: "TripVideo",
    stereotype: "class",
    icon: "box",
    note: tone ? "File" : "File · implements Item",
    props: [
      { key: "name", value: "video.mp4" },
      { key: "size", value: `${VIDEO} MB` },
    ],
    methods: ["size()"],
  });
}

function build(config: PatternConfig): SimStep[] {
  const nested = readBool(config, "trip", true);
  const s = new Scene();

  s.uml("you", 0, 0, {
    title: "You",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "answer", value: "—" }],
    methods: ["checkSize()"],
  });
  s.uml("photos", 0, 0, {
    title: "PhotosFolder",
    stereotype: "class",
    icon: "boxes",
    note: "Folder · implements Item",
    props: [
      { key: "items", value: "1" },
      { key: "total", value: "—" },
    ],
    methods: ["add()", "size()"],
  });
  s.uml("trip", 0, 0, {
    title: "TripFolder",
    stereotype: "class",
    icon: "boxes",
    note: "Folder · implements Item",
    props: [
      { key: "items", value: "2" },
      { key: "total", value: "—" },
    ],
    methods: ["add()", "size()"],
  });
  addFiles(s);
  s.edge("you-photos", "you", "photos", { label: "size()" });
  s.edge("photos-cat", "photos", "cat", { variant: "compose" });
  s.edge("trip-beach", "trip", "beach", { variant: "compose" });
  s.edge("trip-video", "trip", "video", { variant: "compose" });

  s.mem("trip", "Folder [beach.jpg, video.mp4]", "new").mem("photos", "Folder [cat.jpg]", "new");
  s.step({
    title: "Make the files and folders",
    narrative: `TripFolder gets **beach.jpg** (${BEACH} MB) and **video.mp4** (${VIDEO} MB). PhotosFolder starts with just **cat.jpg** (${CAT} MB).`,
    insight: "Files and folders are both an `Item`: anything that can answer `size()`.",
    code: "build",
    active: ["photos", "trip", "cat", "beach", "video"],
  });

  if (nested) {
    s.edge("photos-trip", "photos", "trip", { variant: "compose" });
    s.prop("photos", "items", "2", "success");
    s.mem("photos", "Folder [cat.jpg, Trip]", "value");
    s.step({
      title: "Put Trip inside Photos",
      narrative: "`photos.add(trip)`: a folder goes into a folder exactly the way a file would.",
      insight: "`add()` accepts any `Item`, so nesting needs no special code.",
      code: "nest",
      active: ["photos", "trip"],
      packet: { edge: "photos-trip", label: "add(trip)", tone: "success" },
      calls: { photos: "add()" },
    });
  } else {
    s.patch("trip", { ghost: true });
    s.step({
      title: "Trip stays outside",
      narrative: "This time we skip `photos.add(trip)`, so Photos only holds cat.jpg.",
      insight: "Turn on *Trip inside Photos* to watch the size question travel down a level.",
      code: "nest",
      active: ["photos"],
    });
  }

  s.step({
    title: "You ask the top folder",
    narrative: "`photos.size()`: you only talk to Photos. You don't care what's inside it.",
    insight: "One question to the top of the tree is all the caller ever writes.",
    code: "ask",
    active: ["you", "photos"],
    packet: { edge: "you-photos", label: "size()" },
    calls: { you: "checkSize()", photos: "size()" },
  });

  s.prop("photos", "total", "0 MB");
  s.mem("photos.total", "0");
  s.step({
    title: "Photos asks each item",
    narrative: "A folder doesn't know its own size. It starts at 0 and asks every item inside it.",
    insight: "The folder's job is just: *add up what my items say*.",
    code: "folder-size",
    active: ["photos"],
    calls: { photos: "size()" },
  });

  s.prop("photos", "total", `${CAT} MB`);
  s.mem("photos.total", String(CAT));
  s.step({
    title: `cat.jpg says ${CAT} MB`,
    narrative: `A file is the simple case: it just returns its own size, ${CAT} MB.`,
    insight: "Files are the leaves of the tree; that's where the asking stops.",
    code: "file-size",
    active: ["photos", "cat"],
    packet: { edge: "photos-cat", label: `${CAT} MB`, tone: "success", reverse: true },
    calls: { cat: "size()" },
  });

  if (!nested) {
    s.prop("you", "answer", `${CAT} MB`, "success");
    s.step({
      title: `Photos answers ${CAT} MB`,
      narrative: `Only one item, so the answer comes straight back: **${CAT} MB**.`,
      insight: "Same code works for a flat folder and a deep one.",
      code: "ask",
      active: ["you", "photos"],
      packet: { edge: "you-photos", label: `${CAT} MB`, tone: "success", reverse: true },
      calls: { you: "checkSize()" },
    });
    return s.steps;
  }

  s.step({
    title: "Photos asks Trip the same question",
    narrative: "Trip is a folder, but Photos doesn't check. It calls `item.size()` like it did for the cat photo.",
    insight: "No `if folder… else file…`: every item answers the same question.",
    code: "recurse",
    active: ["photos", "trip"],
    packet: { edge: "photos-trip", label: "size()" },
    calls: { photos: "size()", trip: "size()" },
  });

  s.prop("trip", "total", `${BEACH} MB`);
  s.mem("trip.total", String(BEACH));
  s.step({
    title: `beach.jpg says ${BEACH} MB`,
    narrative: "Trip runs the very same loop on its own items, starting with beach.jpg.",
    insight: "The asking goes down one level, all by itself.",
    code: "file-size",
    active: ["trip", "beach"],
    packet: { edge: "trip-beach", label: `${BEACH} MB`, tone: "success", reverse: true },
    calls: { beach: "size()" },
  });

  s.prop("trip", "total", `${TRIP} MB`, "success");
  s.mem("trip.total", String(TRIP));
  s.step({
    title: `video.mp4 says ${VIDEO} MB`,
    narrative: `Trip adds it up: ${BEACH} + ${VIDEO} = **${TRIP} MB**.`,
    insight: "Each folder only adds up its own items, so the code stays tiny.",
    code: "file-size",
    active: ["trip", "video"],
    packet: { edge: "trip-video", label: `${VIDEO} MB`, tone: "success", reverse: true },
    calls: { video: "size()" },
  });

  s.prop("photos", "total", `${CAT + TRIP} MB`, "success");
  s.mem("photos.total", String(CAT + TRIP));
  s.step({
    title: `Trip answers ${TRIP} MB`,
    narrative: `To Photos, Trip's answer looks just like a file's answer: a number. ${CAT} + ${TRIP} = ${CAT + TRIP}.`,
    insight: "A folder of folders is still just an `Item` from the outside.",
    code: "folder-size",
    active: ["photos", "trip"],
    packet: { edge: "photos-trip", label: `${TRIP} MB`, tone: "success", reverse: true },
    calls: { trip: "size()" },
  });

  s.prop("you", "answer", `${CAT + TRIP} MB`, "success");
  s.step({
    title: `Photos answers ${CAT + TRIP} MB`,
    narrative: `You get **${CAT + TRIP} MB** from one call, however deep the folders go.`,
    insight: "Treat one thing and a group of things the same way, and the tree adds itself up.",
    code: "ask",
    active: ["you", "photos"],
    packet: { edge: "you-photos", label: `${CAT + TRIP} MB`, tone: "success", reverse: true },
    calls: { you: "checkSize()" },
  });

  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("you", 0, 0, {
    title: "You",
    stereotype: "god",
    icon: "phone",
    tone: "danger",
    note: "must know every folder",
    props: [{ key: "answer", value: "—" }],
    methods: ["checkSize()"],
  });
  s.uml("photos", 0, 0, {
    title: "PhotosFolder",
    stereotype: "class",
    icon: "boxes",
    note: "files only",
    props: [{ key: "files", value: "[cat.jpg]" }],
    methods: ["size()"],
  });
  s.uml("trip", 0, 0, {
    title: "TripFolder",
    stereotype: "class",
    icon: "boxes",
    note: "files only",
    props: [{ key: "files", value: "[beach.jpg, video.mp4]" }],
    methods: ["size()"],
  });
  addFiles(s, "danger");
  s.edge("photos-cat", "photos", "cat", { variant: "compose" });
  s.edge("trip-beach", "trip", "beach", { variant: "compose" });
  s.edge("trip-video", "trip", "video", { variant: "compose" });
  s.edge("anti-you-photos", "you", "photos", { variant: "chaos", label: "size()" });
  s.edge("you-trip", "you", "trip", { variant: "chaos", label: "size()" });

  s.step({
    title: "Folders can only hold files",
    narrative: "Each folder has a `files` list and nothing else. There is no way to put Trip *inside* Photos.",
    insight: "When a group can't hold another group, the nesting has to live somewhere else: in your head.",
    code: "files-only",
    active: ["photos", "trip"],
  });

  s.prop("you", "answer", `${CAT} MB`);
  s.step({
    title: `Photos says ${CAT} MB`,
    narrative: `You ask Photos. It counts its own files: **${CAT} MB**.`,
    insight: "Correct, but only for this one folder.",
    code: "count-files",
    active: ["you", "photos"],
    packet: { edge: "anti-you-photos", label: `${CAT} MB`, tone: "warning", reverse: true },
    calls: { photos: "size()" },
  });

  s.prop("you", "answer", `${CAT + TRIP} MB (by hand)`, "warning");
  s.mem("total", `${CAT} + ${TRIP} = ${CAT + TRIP}`, "value");
  s.step({
    title: "Now add Trip yourself",
    narrative: `You remember Trip belongs with Photos, ask it too, and add it up by hand: ${CAT} + ${TRIP} = ${CAT + TRIP} MB.`,
    insight: "Every caller has to know the full list of folders and repeat this sum.",
    code: "by-hand",
    active: ["you", "trip"],
    packet: { edge: "you-trip", label: `${TRIP} MB`, tone: "warning", reverse: true },
    calls: { you: "checkSize()", trip: "size()" },
  });

  s.mem("folders to remember", "2… then 3, 4, 5", "error");
  s.step({
    title: "Each new folder = one more line",
    narrative: "Make a Day2 folder next week? Every place that adds up sizes must now remember Day2 as well.",
    insight: "The structure of your folders is copied into every caller.",
    code: "by-hand",
    active: ["you"],
    calls: { you: "checkSize()" },
  });

  s.prop("you", "answer", `${CAT} MB (Trip missing!)`, "danger");
  s.mem("shared", `${CAT} MB, should be ${CAT + TRIP}`, "error");
  s.step({
    title: "Share Photos with a friend",
    narrative: `You send Photos to a friend. They get **${CAT} MB**: just the cat. The whole trip was never inside it.`,
    insight: "Without a common `Item`, a group can't contain groups, and something always gets left out.",
    code: "broken",
    active: ["you", "photos", "trip"],
    packet: { edge: "anti-you-photos", label: `${CAT} MB only`, tone: "danger", reverse: true },
  });
  return s.steps;
}

export const composite: PatternDefinition = {
  id: "composite",
  name: "Composite",
  category: "structural",
  tagline: "Folders inside folders, one size() for all",
  intent: "Treat a single thing and a group of things the same way, so groups can hold other groups and you can ask the whole tree one question.",
  defaultConfig: { trip: true },
  controls: [{ type: "toggle", key: "trip", label: "Trip inside Photos", icon: "boxes" }],
  build,
  layout: "auto",
  preview: {
    nodes: [[8, 30], [36, 30], [64, 12], [64, 48], [92, 36], [92, 60]],
    edges: [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5]],
  },
  snippets: () => import("./snippets/composite"),
  anti: {
    title: "Folders that can only hold files",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Your data is a tree: folders and files, a menu with sub-menus, a box of smaller boxes.",
      "You want to ask the whole group one question (total size, total price, draw everything) without caring how deep it goes.",
      "Callers should treat one item and a group of items the same way.",
    ],
    avoidWhen: [
      "Your data is a flat list: a simple loop is enough.",
      "Leaves and groups really need different operations; forcing one shared interface leads to methods that make no sense on files (like `add()` on a photo).",
      "The tree is very deep or huge and every question walks all of it: you may need caching.",
    ],
    related: [
      { id: "iterator", note: "Iterator walks through the items of a tree one by one; Composite builds the tree." },
      { id: "visitor", note: "Visitor adds new questions (count photos, find big files) to a Composite tree without changing its classes." },
      { id: "decorator", note: "Decorator wraps exactly one item to add something; Composite holds many items and adds them up." },
    ],
  },
  interview: {
    pitch:
      "Composite lets you treat **one thing and a group of things the same way**. A file and a folder both have `size()`. A file returns its own size. A folder asks each item inside and adds up the answers, and those items can be folders too. So one call to `photos.size()` works however deep the folders go.",
    followUps: [
      {
        level: "beginner",
        q: "What kind of data fits this pattern?",
        a: "Anything shaped like a **tree**: folders and files, menus with sub-menus, a manager with a team. If a thing can contain more things of the same kind, think of Composite.",
      },
      {
        level: "beginner",
        q: "How does a folder know its size?",
        a: "It doesn't store it. It starts at 0, asks every item for `size()` and adds the answers. If an item is a folder, that folder does the same. This is **recursion**.",
      },
      {
        level: "experienced",
        q: "Should `add()` be on the shared `Item` type or only on `Folder`?",
        a: "If it's on `Item`, all items look the same, but `add()` on a photo makes no sense and must fail. If it's only on `Folder`, the compiler protects you, but you sometimes need to know you have a folder. Most people choose the **safe** way: only on `Folder`.",
      },
      {
        level: "experienced",
        q: "What if a folder is put inside itself?",
        a: "Then `size()` never ends. The tree has a **cycle**. Check in `add()`: walk up from this folder to the top, and refuse if you meet the folder you're adding.",
      },
      {
        level: "senior",
        q: "The tree has millions of files and `size()` is slow. What do you do?",
        a: "Store the total in each folder. When a file changes, add the difference to every folder **above** it. Reads become instant, but each write does a little more work. If many writes hit the same top folder, update the totals in the background and accept that they're slightly late.",
      },
      {
        level: "senior",
        q: "How would you store such a tree in a database?",
        a: "Simplest is a `parent_id` on each row, and you read a whole branch with a recursive query. If you read branches often, store the **path** too, such as `/photos/trip/`, so one prefix search finds everything inside. The cost is that moving a folder must update every path under it.",
      },
    ],
    tradeoffs: [
      "Callers stay simple, but the shared interface may include things that don't fit every item.",
      "Asking the whole tree is easy to write and can be slow on big trees.",
      "For a flat list, a loop is enough.",
    ],
  },
  refactor: [
    {
      title: "Give files one shared `Item` shape",
      narrative: "Add an `Item` interface with `size()`. Every file already knows its size, so each one simply implements it.",
      insight: "Once everything answers the same question, a folder doesn't need to care what it's holding.",
      code: "item",
      add: ["cat", "beach", "video"],
    },
    {
      title: "Let folders hold any `Item`",
      narrative: "Change the `files` list into a list of `Item`s. Now `photos.add(trip)` works: a folder can go inside a folder.",
      insight: "The nesting now lives in the data, not in every caller's head.",
      code: "folder-add",
      add: ["photos", "trip"],
      wire: ["photos-trip"],
    },
    {
      title: "A folder adds up what its items say",
      narrative: "`Folder.size()` loops over its items and calls `item.size()`. Trip's 13 MB now flows into Photos automatically.",
      insight: "The sum you wrote by hand moves into the folder itself, once.",
      code: "recurse",
      cut: ["you-trip"],
    },
    {
      title: "You ask only the top folder",
      narrative: "Drop the hand-made sum. You call `photos.size()` and get the full 15 MB, however many folders are inside.",
      insight: "One call at the top replaces a list of folders every caller had to remember.",
      code: "ask",
      cut: ["anti-you-photos"],
      add: ["you"],
      wire: ["you-photos"],
    },
  ],
};
