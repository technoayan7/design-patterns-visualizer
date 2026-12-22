import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const WORDS = ["Buy ", "milk ", "and cake"];
const COUNTS = ["1", "2", "3"] as const;

const show = (text: string) => `"${text}"`;

function build(config: PatternConfig): SimStep[] {
  const edits = Number(readString(config, "edits", COUNTS, "3"));
  const undo = readBool(config, "undo", true);
  const s = new Scene();
  const saved: string[] = [];
  let text = "";

  s.uml("editor", 0, 0, {
    title: "Editor",
    stereotype: "class",
    icon: "code",
    note: "the notes app's text box",
    props: [{ key: "text", value: show("") }],
    methods: ["type()", "save()", "restore()"],
  });
  s.uml("snapshot", 400, -150, {
    title: "Snapshot",
    stereotype: "class",
    icon: "lock",
    note: "sealed: only Editor can read it",
    props: [
      { key: "contents", value: "🔒 private" },
      { key: "made so far", value: "0" },
    ],
  });
  s.uml("history", 400, 150, {
    title: "History",
    stereotype: "class",
    icon: "layers",
    note: "the undo stack",
    props: [{ key: "saved", value: "0" }],
    methods: ["push()", "pop()"],
  });
  s.edge("editor-snapshot", "editor", "snapshot", { label: "creates" });
  s.edge("editor-history", "editor", "history", { label: "push / pop" });
  s.edge("history-snapshot", "history", "snapshot", { variant: "compose", label: "holds" });
  s.mem("editor.text", show(""), "new").mem("history", "[]", "new");
  s.step({
    title: "Open a blank note",
    narrative: "We have an `Editor` with empty text and an empty `History` (the undo stack).",
    insight: "Two jobs, two classes: the editor owns the text, the history just remembers.",
    code: "new",
    active: ["editor", "history"],
  });

  for (let i = 0; i < edits; i++) {
    saved.push(text);
    s.prop("snapshot", "made so far", i + 1);
    s.prop("history", "saved", saved.length, "success");
    s.mem("history", `[${saved.map((_, k) => `snap#${k + 1}`).join(", ")}]`);
    s.step({
      title: `Before edit ${i + 1}: save a snapshot`,
      narrative: `\`history.push(editor.save())\`: the editor packs ${show(text)} into a sealed \`Snapshot\`, and History puts it on top of the stack.`,
      insight: "History can hold the snapshot but can't open it; only the Editor knows what's inside.",
      code: "push",
      active: ["editor", "snapshot", "history"],
      packet: { edge: "editor-history", label: `push(snap#${saved.length})` },
      calls: { editor: "save()", history: "push()" },
    });
    text += WORDS[i];
    s.prop("editor", "text", show(text), "accent");
    s.mem("editor.text", show(text));
    s.step({
      title: `Type "${WORDS[i].trim()}"`,
      narrative: `\`editor.type("${WORDS[i]}")\` changes the note to ${show(text)}.`,
      insight: "Editing is normal code; undo support didn't make it more complicated.",
      code: "type",
      active: ["editor"],
      calls: { editor: "type()" },
    });
  }

  if (undo) {
    const last = saved.pop() ?? "";
    s.prop("history", "saved", saved.length, "warning");
    s.mem("history", saved.length ? `[${saved.map((_, k) => `snap#${k + 1}`).join(", ")}]` : "[]");
    s.step({
      title: "Ctrl+Z: pop the last snapshot",
      narrative: `\`history.pop()\` hands back snapshot #${saved.length + 1}, the one taken just before the last edit.`,
      insight: "Last saved, first restored: a stack is exactly what undo needs.",
      code: "undo",
      active: ["editor", "history"],
      packet: { edge: "editor-history", label: `snap#${saved.length + 1}`, reverse: true, tone: "warning" },
      calls: { history: "pop()" },
    });
    text = last;
    s.prop("editor", "text", show(text), "success");
    s.mem("editor.text", show(text));
    s.step({
      title: `Restored: ${show(text)}`,
      narrative: "`editor.restore(snapshot)` opens the sealed box and puts the old text back.",
      insight: "Only the Editor reads the snapshot, so its private fields stay private.",
      code: "restore",
      active: ["editor", "snapshot"],
      packet: { edge: "editor-snapshot", label: "restore()", reverse: true, tone: "success" },
      calls: { editor: "restore()" },
    });
  } else {
    s.step({
      title: "Ready to undo any time",
      narrative: `The note says ${show(text)} and History holds ${saved.length} snapshot${saved.length === 1 ? "" : "s"}. Turn on *Press undo* to go back one step.`,
      insight: "Snapshots are cheap to keep until you need them.",
      code: "undo",
      active: ["editor", "history"],
    });
  }

  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("app", -400, 0, {
    title: "NotesApp",
    stereotype: "god",
    icon: "phone",
    tone: "danger",
    note: "pokes inside the editor",
    methods: ["undo()"],
  });
  s.uml("editor", 0, -150, {
    title: "Editor",
    stereotype: "class",
    icon: "code",
    tone: "danger",
    note: "all fields public",
    props: [
      { key: "text", value: show("") },
      { key: "fontSize", value: "12" },
    ],
  });
  s.uml("history", 0, 150, {
    title: "History",
    stereotype: "class",
    icon: "layers",
    props: [{ key: "saved", value: "[]" }],
  });
  s.edge("app-editor", "app", "editor", { variant: "chaos", label: "reads/writes fields" });
  s.edge("app-history", "app", "history", { variant: "chaos", label: "push(text)" });
  s.step({
    title: "Editor's fields are wide open",
    narrative: "`text` and `fontSize` are public so outside code can save and restore them.",
    insight: "Anyone can change the editor without asking it.",
    code: "fields",
    active: ["editor"],
  });
  s.prop("history", "saved", `[${show("")}]`);
  s.step({
    title: "The app copies just the text",
    narrative: "Before the edit, `history.push(editor.text)`. The app decides what counts as \"state\".",
    insight: "Outside code must know every field the editor has.",
    code: "copy",
    active: ["app", "editor", "history"],
    packet: { edge: "app-history", label: "push(text)", tone: "danger" },
  });
  s.prop("editor", "text", show("Buy milk")).prop("editor", "fontSize", "20", "warning");
  s.step({
    title: "Type and make it bigger",
    narrative: "The user types \"Buy milk\" and bumps the font to 20.",
    insight: "Two things changed, but only one was saved.",
    code: "edit",
    active: ["editor"],
  });
  s.prop("editor", "text", show(""), "success").prop("history", "saved", "[]");
  s.step({
    title: "Undo writes the text back",
    narrative: "`editor.text = history.pop()` reaches straight into the editor.",
    insight: "Restore logic lives far away from the data it restores.",
    code: "undo",
    active: ["app", "editor"],
    packet: { edge: "app-editor", label: "text = pop()", tone: "danger" },
  });
  s.prop("editor", "fontSize", "20 (not undone!)", "danger");
  s.mem("bug", "font stays 20", "error");
  s.step({
    title: "Undo is half-broken",
    narrative: "The text came back, but the font is still 20. Nobody remembered `fontSize` was a field.",
    insight: "Every new field is a new chance to forget it. That's the bug Memento prevents.",
    code: "bug",
    active: ["editor", "app"],
  });
  return s.steps;
}

export const memento: PatternDefinition = {
  id: "memento",
  name: "Memento",
  category: "behavioral",
  tagline: "Ctrl+Z in a notes app → sealed snapshots",
  intent: "Save an object's state in a sealed snapshot so you can restore it later, without letting anyone else peek inside. It's how Ctrl+Z works.",
  defaultConfig: { edits: "3", undo: true },
  controls: [
    {
      type: "select",
      key: "edits",
      label: "Edits",
      options: [
        { value: "1", label: "1 edit", icon: "code" },
        { value: "2", label: "2 edits", icon: "code" },
        { value: "3", label: "3 edits", icon: "code" },
      ],
    },
    { type: "toggle", key: "undo", label: "Press undo", icon: "reset" },
  ],
  build,
  layout: "auto",
  preview: { nodes: [[20, 30], [80, 12], [80, 48]], edges: [[0, 1], [0, 2], [2, 1]] },
  snippets: () => import("./snippets/memento"),
  anti: {
    title: "Outside code copies public fields",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "You need undo, redo or \"go back to the last save\" (like Ctrl+Z or a game checkpoint).",
      "The object's insides should stay private, but you still want to save and restore them.",
      "You want to try something and roll back if it goes wrong.",
    ],
    avoidWhen: [
      "The state is huge (a whole image or database): full snapshots eat memory, so store just the changes.",
      "The state is one simple public value: a plain variable copy is enough.",
      "You need undo of *actions* with side effects (sent emails): **Command** with an `undo()` fits better.",
    ],
    related: [
      { id: "command", note: "Command undoes by running the opposite action; Memento undoes by restoring a saved copy." },
      { id: "prototype", note: "Prototype also copies an object, but to make new ones, not to go back in time." },
      { id: "iterator", note: "An iterator can keep a memento of its position to resume later." },
    ],
  },
  interview: {
    pitch:
      "Memento saves an object's state in a **sealed snapshot**, so you can go back later. The `Editor` makes a `Snapshot` of its text and font size, and `History` keeps a pile of them. Undo takes the top one and gives it back to the editor. `History` can hold snapshots but **can't look inside**.",
    followUps: [
      {
        level: "beginner",
        q: "Who does what in this pattern?",
        a: "The `Editor` makes snapshots and restores them, because only it knows its own fields. `History` stores them. The `Snapshot` is a closed box. The books call these **originator**, **caretaker** and **memento**.",
      },
      {
        level: "beginner",
        q: "Why not let `History` copy the fields itself?",
        a: "Because it will miss one. In the version without the pattern, the text came back but the font size didn't. When the editor saves itself, a new field is added to the snapshot in the same class.",
      },
      {
        level: "experienced",
        q: "Memento vs Command for undo?",
        a: "**Memento** saves *how things were* and puts that back. It's simple and exact, but uses more memory. **Command** saves *what was done* and runs the opposite. It's smaller, but every action needs a correct `undo()`. Many editors use both.",
      },
      {
        level: "experienced",
        q: "How do you add redo?",
        a: "Keep **two stacks**. On undo, save the current state on the redo stack, then restore the last snapshot. On redo, do the opposite. When the user types something new, **clear** the redo stack, because that future no longer exists.",
      },
      {
        level: "senior",
        q: "The document is 50 MB. How do you keep undo cheap?",
        a: "Don't copy all of it each time. Save only the **changes**, plus a full snapshot now and then so you can restore quickly. Or split the document into **immutable** pieces, and let snapshots share the pieces that didn't change. Also group typing into one step, and set a limit on history.",
      },
      {
        level: "senior",
        q: "How does undo work when several people edit the same document?",
        a: "A snapshot would wipe out other people's work. *Undo* should mean *undo **my** last change*. So you store operations, not snapshots, and adjust them for what others did since. Tools use **operational transformation** or **CRDTs** for this. It's hard, so use a tested library.",
      },
    ],
    tradeoffs: [
      "Exact and simple undo, paid for with memory.",
      "Private fields stay private, but the object must keep `save()` and `restore()` up to date.",
      "It only restores the object. It can't take back an email you already sent.",
    ],
  },
  refactor: [
    {
      title: "Editor creates its own Snapshot",
      narrative: "Add `save()` to Editor: it packs *all* its fields into a `Snapshot` nobody else can open.",
      insight: "The class that owns the data decides what \"state\" means.",
      code: "save",
      add: ["snapshot"],
      wire: ["editor-snapshot"],
    },
    {
      title: "History stores snapshots, not strings",
      narrative: "History becomes a stack of `Snapshot`s. It keeps them but can't read them.",
      insight: "The keeper no longer needs to know the editor's fields.",
      code: "push",
      add: ["history"],
      wire: ["history-snapshot", "editor-history"],
    },
    {
      title: "Close the editor's fields",
      narrative: "Fields go private; `restore(snapshot)` is the only way back in. Font size is saved too, automatically.",
      insight: "New fields can't be forgotten, because Editor saves itself.",
      code: "restore",
      cut: ["app-editor"],
      add: ["editor"],
    },
    {
      title: "Undo is two calls",
      narrative: "`editor.restore(history.pop())`. The meddling NotesApp logic is gone.",
      insight: "Nobody reaches into anybody else's data any more.",
      code: "undo",
      cut: ["app"],
    },
  ],
};
