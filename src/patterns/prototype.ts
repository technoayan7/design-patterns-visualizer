import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const COPIES = ["deep", "shallow"] as const;
const PARTY = "Aisha's party, Sat 6 pm";

function build(config: PatternConfig): SimStep[] {
  const shallow = readString(config, "copy", COPIES, "deep") === "shallow";
  const s = new Scene();

  s.uml("host", 0, 0, {
    title: "Host",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "cards made", value: "0" }],
    methods: ["main()"],
  });
  s.uml("invite", 0, 0, {
    title: "Invitation",
    stereotype: "class",
    icon: "mail",
    note: "the design, made once",
    props: [{ key: "guest", value: "Guest" }, { key: "party", value: PARTY }],
    methods: ["clone()"],
  });
  s.uml("stickers", 0, 0, {
    title: "StickerList",
    stereotype: "class",
    icon: "sparkles",
    note: "the design's own list",
    props: [{ key: "items", value: "[balloon]" }],
  });
  s.edge("host-invite", "host", "invite", { label: "design once" });
  s.edge("invite-stickers", "invite", "stickers", { variant: "compose", label: "has" });
  s.mem("design", "Invitation(Guest)", "new");
  s.mem("design.stickers", "[balloon]", "value");
  s.step({
    title: "Design one invitation",
    narrative: "The host designs one card: party name, time, and a balloon sticker. This is the *prototype*.",
    insight: "The careful work is done once.",
    code: "design",
    active: ["host", "invite", "stickers"],
  });

  const makeCard = (id: string, name: string, n: number) => {
    s.uml(id, 0, 0, {
      title: `${name}Card`,
      stereotype: "class",
      icon: "mail",
      note: "copy of the design",
      props: [
        { key: "guest", value: "Guest" },
        { key: "party", value: PARTY },
        { key: "stickers", value: shallow ? "→ same list as design" : "[balloon] (own copy)", tone: shallow ? "warning" : "success" },
      ],
    });
    s.edge(`invite-${id}`, "invite", id, { label: "clone()" });
    if (shallow) s.edge(`${id}-stickers`, id, "stickers", { variant: "compose", label: "shares!" });
    s.prop("host", "cards made", n);
  };

  makeCard("riya", "Riya", 1);
  s.mem("riya", "Invitation(Guest)", "new");
  s.mem("riya.stickers", shallow ? "same list as design" : "[balloon] (new list)", shallow ? "ref" : "new");
  s.step({
    title: "clone() a card for Riya",
    narrative: shallow
      ? "`clone()` copies the card, but a **shallow** copy only copies the *address* of the sticker list. Riya's card points at the design's list."
      : "`clone()` copies the card, and a **deep** copy also makes a brand-new sticker list for Riya.",
    insight: shallow ? "Two cards, one shared sticker list: trouble is waiting." : "Riya's card is fully independent of the design.",
    code: "clone-riya",
    active: ["invite", "riya"],
    packet: { edge: "invite-riya", label: "clone()", tone: "success" },
    calls: { invite: "clone()" },
  });

  s.prop("riya", "guest", "Riya", "success");
  s.mem("riya", "Invitation(Riya)", "value");
  s.step({
    title: "Change only the name",
    narrative: "Write “Riya” on the copy. Everything else came from the design for free.",
    insight: "Each new card is a copy plus one small change.",
    code: "rename",
    active: ["host", "riya"],
  });

  makeCard("arjun", "Arjun", 2);
  s.prop("arjun", "guest", "Arjun", "success");
  s.mem("arjun", "Invitation(Arjun)", "new");
  s.step({
    title: "Same again for Arjun",
    narrative: "Another `clone()`, another name. No need to retype the party details.",
    insight: "Ten guests would be ten tiny copies, not ten full designs.",
    code: "clone-arjun",
    active: ["invite", "arjun"],
    packet: { edge: "invite-arjun", label: "clone()", tone: "success" },
    calls: { invite: "clone()" },
  });

  if (shallow) {
    s.prop("stickers", "items", "[balloon, star]", "danger");
    s.mem("design.stickers", "[balloon, star]", "error");
  } else {
    s.prop("riya", "stickers", "[balloon, star]", "success");
    s.mem("riya.stickers", "[balloon, star]", "value");
  }
  s.step({
    title: "Riya gets a star sticker",
    narrative: shallow
      ? "The host adds a ⭐ to Riya's card, but that list is the *shared* one. The star lands on the design's list."
      : "The host adds a ⭐ to Riya's card. It goes into Riya's own list.",
    insight: shallow ? "Changing one copy quietly changed all of them." : "Changing one copy leaves the others alone.",
    code: "sticker",
    active: shallow ? ["riya", "stickers", "arjun", "invite"] : ["riya"],
  });

  if (shallow) {
    s.prop("arjun", "stickers", "[balloon, star] ✗", "danger");
    s.mem("arjun.stickers", "[balloon, star] (didn't ask!)", "error");
  } else {
    s.prop("arjun", "stickers", "[balloon]", "success");
    s.mem("arjun.stickers", "[balloon]", "value");
  }
  s.step({
    title: shallow ? "Arjun's card has a star too!" : "Only Riya's card has the star",
    narrative: shallow
      ? "Printing the cards: Arjun's card *and* the design now show the star. Every shallow copy shares one list."
      : "Printing the cards: Riya has [balloon, star], Arjun still has [balloon]. Each card owns its list.",
    insight: shallow ? "Shallow copies are fine for plain text, but lists must be copied too." : "Deep copy = each card owns everything inside it.",
    code: "print",
    active: ["riya", "arjun"],
    calls: { host: "main()" },
  });

  s.step({
    title: "Copy, then tweak",
    narrative: shallow
      ? "Fix: make `clone()` create a **new** sticker list. Switch the control to *Deep copy* to see it work."
      : "One design, many cards, each changed in one small place. Switch to *Shallow copy* to see what goes wrong.",
    insight: "Prototype saves rebuilding from scratch, as long as clone() copies the lists inside.",
    code: "deep",
    active: ["invite", "riya", "arjun"],
    calls: { invite: "clone()" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("host", 0, 0, {
    title: "Host",
    stereotype: "god",
    icon: "phone",
    tone: "danger",
    note: "types every card by hand",
    props: [{ key: "fields typed", value: "0" }],
  });
  s.uml("riya", 0, 0, {
    title: "RiyaCard",
    stereotype: "class",
    icon: "mail",
    props: [{ key: "guest", value: "Riya" }, { key: "party", value: PARTY }, { key: "stickers", value: "[balloon]" }],
  });
  s.edge("h-riya", "host", "riya", { variant: "chaos", label: "type all fields" });
  s.prop("host", "fields typed", 3);
  s.step({
    title: "Type Riya's card from scratch",
    narrative: "The host fills in every field for Riya: name, party, time, stickers.",
    insight: "Fine for one card.",
    code: "riya",
    active: ["host", "riya"],
    packet: { edge: "h-riya", label: "new Invitation(…all fields)", tone: "warning" },
  });
  s.uml("arjun", 0, 0, {
    title: "ArjunCard",
    stereotype: "class",
    icon: "mail",
    props: [{ key: "guest", value: "Arjun" }, { key: "party", value: PARTY }, { key: "stickers", value: "[balloon]" }],
  });
  s.edge("h-arjun", "host", "arjun", { variant: "chaos", label: "type all fields again" });
  s.prop("host", "fields typed", 6);
  s.step({
    title: "Copy-paste for Arjun",
    narrative: "Same party, same stickers, all typed again. Only the name is different.",
    insight: "The party details now live in two places.",
    code: "arjun",
    active: ["host", "arjun"],
    packet: { edge: "h-arjun", label: "new Invitation(…all fields)", tone: "warning" },
  });
  s.prop("riya", "party", "Aisha's party, Sat 7 pm", "success");
  s.prop("arjun", "party", PARTY + " ✗", "danger");
  s.mem("arjun card", "still says 6 pm", "error");
  s.step({
    title: "Party moves to 7 pm",
    narrative: "The host fixes Riya's card, but forgets Arjun's. His card still says **6 pm**.",
    insight: "Copy-paste means every change must be made everywhere, by hand.",
    code: "breaks",
    active: ["riya", "arjun"],
  });
  s.step({
    title: "Arjun arrives an hour early",
    narrative: "Arjun turns up at 6 pm to an empty hall.",
    insight: "With Prototype, every card is cloned from one design, so the time changes in one place.",
    code: "print",
    active: ["arjun"],
  });
  return s.steps;
}

export const prototype: PatternDefinition = {
  id: "prototype",
  name: "Prototype",
  category: "creational",
  tagline: "Design one invitation, then copy it for each guest",
  intent: "Make new objects by copying a ready-made one and changing just what differs.",
  defaultConfig: { copy: "deep" },
  controls: [
    {
      type: "select",
      key: "copy",
      label: "Copy type",
      options: [
        { value: "deep", label: "Deep copy", icon: "layers" },
        { value: "shallow", label: "Shallow copy", icon: "cable" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: { nodes: [[10, 50], [40, 50], [40, 85], [75, 25], [75, 70]], edges: [[0, 1], [1, 2], [1, 3], [1, 4]] },
  snippets: () => import("./snippets/prototype"),
  anti: {
    title: "Type every card from scratch",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Making an object from scratch is a lot of work, but copies differ only a little, like party invitations or a game's enemy units.",
      "You want new objects to start from a known good setup, like “duplicate slide” in a presentation app.",
      "You don't want code to depend on exactly which class it is copying.",
    ],
    avoidWhen: [
      "Objects are cheap and simple to make: just call the constructor.",
      "The object holds things that must not be copied blindly (open files, connections).",
      "Deep vs shallow copy gets confusing: lists and nested objects inside must be copied too.",
    ],
    related: [
      { id: "factory", note: "Factory Method creates through a subclass; Prototype creates by copying a sample." },
      { id: "builder", note: "Builder builds from scratch step by step; Prototype starts from a finished copy." },
      { id: "memento", note: "Memento also copies an object, but to restore it later, not to make a new one." },
    ],
  },
  interview: {
    pitch:
      "Prototype makes a new object by **copying a ready one** and changing only what's different. The host designs one party card, then calls `design.clone()` for each guest and writes the name. Party, time and stickers come along for free. The thing to get right is **deep vs shallow copy**: the copy needs its own sticker list.",
    followUps: [
      {
        level: "beginner",
        q: "When is copying better than creating?",
        a: "When most of the setup is the same each time. With 50 guests, only the name changes. Typing the party time 50 times is slow, and one wrong time sends a guest to an empty hall.",
      },
      {
        level: "beginner",
        q: "What is the difference between a shallow copy and a deep copy?",
        a: "A **shallow copy** copies the card but *shares* the sticker list with the original. Add a sticker to Riya's card and it shows up on every card. A **deep copy** makes a new list too, so each card is separate.",
      },
      {
        level: "experienced",
        q: "How do you write `clone()` safely?",
        a: "Copy simple values as they are. Make new copies of lists and objects that can change. Things that **never** change can be shared safely. In Java, many people avoid the built-in `Cloneable` and write a **copy constructor** instead, because it's clearer.",
      },
      {
        level: "experienced",
        q: "What should you never copy blindly?",
        a: "Things that must be unique or that belong to the system: ids, open files, network connections and locks. Give the copy a new id, and let it open its own connection.",
      },
      {
        level: "senior",
        q: "Copying is slow because the object is huge. What can you do?",
        a: "Share the parts and copy only when someone changes them. This is called **copy-on-write**. If the parts are **immutable**, you don't need to copy them at all. Measure first, because a plain copy is often fast enough.",
      },
      {
        level: "senior",
        q: "Where does this idea show up in larger systems?",
        a: "Anywhere a ready sample is copied: virtual machine images, container images, database templates for tests, or \"duplicate this project\" buttons. The same questions come back at that size: what is shared, what gets a new id, and what secrets must **not** be copied?",
      },
    ],
    tradeoffs: [
      "Fast and simple to make many similar objects, but a wrong shallow copy causes bugs that are hard to find.",
      "The caller doesn't need to know the exact class. The class must keep `clone()` correct whenever a field is added.",
      "If objects are cheap to make, a constructor is easier to understand.",
    ],
  },
  refactor: [
    {
      title: "Design the card once",
      narrative: "Make one `Invitation` with the party details and stickers. This is the sample every card will come from.",
      insight: "The party time now lives in one place.",
      code: "design",
      add: ["host", "invite"],
      wire: ["host-invite"],
    },
    {
      title: "Clone instead of retyping",
      narrative: "Stop typing every field. Each guest's card is `design.clone()` plus a new name.",
      insight: "A time change in the design reaches every new card.",
      code: "clone-riya",
      cut: ["h-riya", "h-arjun"],
      add: ["riya", "arjun"],
      wire: ["invite-riya", "invite-arjun"],
    },
    {
      title: "Give each copy its own sticker list",
      narrative: "Inside `clone()`, make a new sticker list for the copy (a deep copy) instead of sharing the design's.",
      insight: "Changing one card can never leak into the others.",
      code: "deep",
      add: ["stickers"],
      wire: ["invite-stickers"],
    },
  ],
};
