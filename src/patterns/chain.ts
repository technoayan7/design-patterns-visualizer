import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const QUESTIONS = ["faq", "refund", "complaint"] as const;
type Question = (typeof QUESTIONS)[number];

type HelperId = "bot" | "agent" | "manager";

interface Ask {
  text: string;
  answeredBy: HelperId;
  answer: string;
}

const ASK: Record<Question, Ask> = {
  faq: { text: "Where is my parcel?", answeredBy: "bot", answer: "It arrives on Friday." },
  refund: { text: "Refund my ₹499 shoes", answeredBy: "agent", answer: "Refund of ₹499 started." },
  complaint: { text: "The delivery guy was rude!", answeredBy: "manager", answer: "So sorry! Here is a ₹200 voucher." },
};

const HELPERS: Array<{ id: HelperId; title: string; skill: string; tag: string }> = [
  { id: "bot", title: "ChatBot", skill: "simple FAQs", tag: "bot" },
  { id: "agent", title: "SupportAgent", skill: "refunds", tag: "agent" },
  { id: "manager", title: "Manager", skill: "anything left", tag: "manager" },
];

function build(config: PatternConfig): SimStep[] {
  const q = readString(config, "question", QUESTIONS, "faq");
  const ask = ASK[q];
  const s = new Scene();

  s.uml("customer", 0, 0, {
    title: "Customer",
    stereotype: "client",
    icon: "message",
    props: [{ key: "question", value: ask.text }],
    methods: ["ask()"],
  });
  for (const h of HELPERS) {
    s.uml(h.id, 0, 0, {
      title: h.title,
      stereotype: "class",
      icon: h.id === "bot" ? "sparkles" : h.id === "agent" ? "phone" : "shield",
      note: "extends Support",
      props: [
        { key: "can answer", value: h.skill },
        { key: "next", value: "none", tone: "warning" },
      ],
      methods: ["handle()"],
    });
  }
  s.mem("bot", "new ChatBot()", "new").mem("agent", "new SupportAgent()", "new").mem("manager", "new Manager()", "new");
  s.step({
    title: "Three helpers, each with one job",
    narrative: "The `ChatBot` knows FAQs, the `SupportAgent` does refunds, the `Manager` handles anything else. Each one only has a `next` slot, still empty.",
    insight: "Each helper is small and knows nothing about the others.",
    code: "new",
    active: ["bot", "agent", "manager"],
  });

  s.edge("bot-agent", "bot", "agent", { label: "next" });
  s.edge("agent-manager", "agent", "manager", { label: "next" });
  s.prop("bot", "next", "SupportAgent", "success").prop("agent", "next", "Manager", "success");
  s.mem("bot.next", "→ SupportAgent", "ref").mem("agent.next", "→ Manager", "ref");
  s.step({
    title: "Line them up: ChatBot → SupportAgent → Manager",
    narrative: "We set each helper's `next`. Cheap helpers go first, so the busy manager only sees what nobody else could answer.",
    insight: "The order is set up in one place, so you can add or reorder helpers without touching their code.",
    code: "link",
    active: ["bot", "agent", "manager"],
  });

  s.edge("customer-bot", "customer", "bot", { label: "handle()" });
  s.mem("question", `"${ask.text}"`, "new");
  s.step({
    title: "The customer asks the first helper",
    narrative: `The customer types **"${ask.text}"** and hands it to the \`ChatBot\`. They don't know who will finally answer.`,
    insight: "The customer only knows the front of the line, not the whole line.",
    code: "ask",
    active: ["customer", "bot"],
    packet: { edge: "customer-bot", label: ask.text },
    calls: { customer: "ask()", bot: "handle()" },
  });

  let hops = 0;
  for (let i = 0; i < HELPERS.length; i++) {
    const h = HELPERS[i];
    const incoming = i === 0 ? "customer-bot" : `${HELPERS[i - 1].id}-${h.id}`;
    hops++;
    s.mem("helpers asked", hops);
    if (h.id === ask.answeredBy) {
      s.prop(h.id, "status", "answers it", "success");
      s.mem("answer", `"${ask.answer}"`, "value");
      s.step({
        title: `${h.title} can answer — the chain stops`,
        narrative: `This is a ${h.skill === "anything left" ? "job for the boss" : h.skill.replace(/s$/, "")} question, so \`${h.title}\` replies **"${ask.answer}"** and does not pass it on.`,
        insight: "Stopping is simple: the helper just returns an answer instead of calling `next`.",
        code: h.tag,
        active: [h.id],
        packet: { edge: incoming, label: ask.answer, tone: "success", reverse: true },
        calls: { [h.id]: "handle()" },
      });
      break;
    }
    const next = HELPERS[i + 1];
    s.prop(h.id, "status", "can't answer", "warning");
    s.step({
      title: `${h.title} can't help, passes it on`,
      narrative: `\`${h.title}\` only handles ${h.skill}. It hands the question to its \`next\`, \`${next.title}\`.`,
      insight: "Each helper decides for itself: answer it, or pass it along.",
      code: "pass",
      active: [h.id, next.id],
      packet: { edge: `${h.id}-${next.id}`, label: ask.text },
      calls: { [h.id]: "handle()", [next.id]: "handle()" },
    });
  }

  s.prop("customer", "reply", ask.answer, "success");
  s.step({
    title: "The customer gets a reply",
    narrative: `The answer travels back to the customer after **${hops}** helper${hops > 1 ? "s" : ""}. Pick another question above to see a different helper answer.`,
    insight: "Adding a new helper (say, a `WarrantyDesk`) is one new class and one new link — nobody else changes.",
    code: "result",
    active: ["customer", ask.answeredBy],
    packet: { edge: "customer-bot", label: ask.answer, tone: "success", reverse: true },
    calls: { customer: "ask()" },
  });
  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const q = readString(config, "question", QUESTIONS, "faq");
  const ask = ASK[q];
  const s = new Scene();
  s.uml("customer", 0, 0, { title: "Customer", stereotype: "client", icon: "message", props: [{ key: "question", value: ask.text }], methods: ["ask()"] });
  s.uml("desk", 0, 0, {
    title: "SupportDesk",
    stereotype: "god",
    icon: "server",
    tone: "danger",
    note: "one big if / else",
    props: [
      { key: "branches", value: "3", tone: "warning" },
      { key: "does", value: "FAQ + refunds + complaints", tone: "danger" },
    ],
    methods: ["handle()"],
  });
  s.edge("ask", "customer", "desk", { variant: "chaos", label: "handle()" });
  s.mem("desk", "SupportDesk (all rules inside)", "error");
  s.step({
    title: "One class answers everything",
    narrative: "`SupportDesk.handle()` is a single `if / else if` ladder: FAQ, refund, complaint — all in one method.",
    insight: "Every new kind of question means editing this same method.",
    code: "faq",
    active: ["desk"],
  });
  s.step({
    title: "The customer asks",
    narrative: `**"${ask.text}"** goes straight into the big method.`,
    insight: "Nothing is wrong yet — the pain shows up when things change.",
    code: "ask",
    active: ["customer", "desk"],
    packet: { edge: "ask", label: ask.text, tone: "danger" },
    calls: { desk: "handle()" },
  });
  s.prop("desk", "matched", q, "warning");
  s.step({
    title: `The ladder finds the "${q}" branch`,
    narrative: `It checks each \`if\` from the top until \`"${q}"\` matches and returns **"${ask.answer}"**.`,
    insight: "To test the refund rule you must load the whole desk.",
    code: q,
    active: ["desk"],
    packet: { edge: "ask", label: ask.answer, tone: "danger", reverse: true },
    calls: { desk: "handle()" },
  });
  s.uml("warranty", 0, 0, {
    title: "WarrantyDesk",
    stereotype: "class",
    icon: "shield",
    ghost: true,
    tone: "danger",
    props: [{ key: "status", value: "needs else-if #4", tone: "danger" }],
  });
  s.edge("desk-warranty", "desk", "warranty", { variant: "chaos" });
  s.prop("desk", "branches", "3 (missing one)", "danger");
  s.mem("reply", '"Nobody can help with: warranty"', "error");
  s.step({
    title: "A new question type breaks it",
    narrative: "A customer asks about **warranty**. No branch matches, so they get *“Nobody can help”*. Fixing it means editing the big method again.",
    insight: "With a chain, warranty is one new helper linked into the line — no old code is touched.",
    code: "broken",
    active: ["desk", "warranty"],
    packet: { edge: "desk-warranty", label: "warranty?", tone: "danger" },
  });
  return s.steps;
}

export const chain: PatternDefinition = {
  id: "chain",
  name: "Chain of Responsibility",
  category: "behavioral",
  tagline: "Customer support: bot → agent → manager",
  intent: "Pass a request along a line of helpers. Each one either handles it or hands it to the next, so the sender never needs to know who will answer.",
  defaultConfig: { question: "faq" },
  controls: [
    {
      type: "select",
      key: "question",
      label: "Customer question",
      options: [
        { value: "faq", label: "Simple FAQ", icon: "message" },
        { value: "refund", label: "Refund", icon: "wallet" },
        { value: "complaint", label: "Complaint", icon: "bell" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 50], [35, 50], [60, 50], [85, 50]],
    edges: [[0, 1], [1, 2], [2, 3]],
  },
  snippets: () => import("./snippets/chain"),
  anti: {
    title: "One big if / else support desk",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "A request may be handled by one of several helpers, tried in order (like support levels, or app middleware).",
      "You want to add, remove or reorder helpers without editing the others.",
      "The sender shouldn't care who finally answers.",
    ],
    avoidWhen: [
      "There are only two fixed cases — a plain `if` is clearer.",
      "Every helper must always run (like logging) — that's a **Decorator** stack, not a chain that stops early.",
      "A question can fall off the end unanswered; make sure the last helper always replies.",
    ],
    related: [
      { id: "decorator", note: "Also a line of linked objects, but every decorator runs; a chain stops at the first helper that answers." },
      { id: "command", note: "The thing travelling down the chain is often a command object." },
      { id: "composite", note: "A helper's `next` can be its parent in a tree, like a click bubbling up a web page." },
    ],
  },
  refactor: [
    {
      title: "Move the FAQ branch into `ChatBot`",
      narrative: "Create a `Support` base class with `handle()` and a `next` slot. The FAQ `if` becomes the `ChatBot` class.",
      insight: "Each branch becomes a small class you can read and test alone.",
      code: "bot",
      add: ["bot"],
    },
    {
      title: "Move refunds into `SupportAgent`",
      narrative: "The refund branch becomes `SupportAgent`, and the bot's `next` points to it.",
      insight: "An `else if` turns into a link in a line.",
      code: "agent",
      add: ["agent"],
      wire: ["bot-agent"],
    },
    {
      title: "Complaints go to the `Manager`",
      narrative: "The last branch becomes `Manager`, who answers anything left, so nobody falls off the end.",
      insight: "The last helper is the safety net.",
      code: "manager",
      add: ["manager"],
      wire: ["agent-manager"],
    },
    {
      title: "Delete the big desk",
      narrative: "`SupportDesk` is gone. The customer just asks the `ChatBot`; warranty will be one more helper in the line.",
      insight: "New question types now mean a new class, not a bigger method.",
      code: "ask",
      cut: ["desk", "warranty"],
      add: ["customer"],
      wire: ["customer-bot"],
    },
  ],
};
