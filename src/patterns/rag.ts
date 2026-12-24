import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const QUESTION = "Can I carry unused holidays into next year?";

function build(config: PatternConfig): SimStep[] {
  const changed = readBool(config, "changed");
  const missing = readBool(config, "missing");
  const badChunks = readBool(config, "badChunks");
  const total = badChunks ? 600 : 120;
  const s = new Scene();

  s.infra("docs", 0, 0, { caption: "company pages", title: "Holiday rules", icon: "book", props: [{ key: "pages", value: "40" }] });
  s.infra("cutter", 0, 0, { caption: "runs before", title: "Cut & embed", icon: "layers", props: [{ key: "chunks", value: "0" }] });
  s.group("before", { title: "Before: prepare the book", members: ["docs", "cutter"], icon: "book" });
  s.infra("asha", 0, 0, { caption: "employee", title: "Asha", icon: "user", props: [{ key: "knows", value: "nothing yet" }] });
  s.infra("app", 0, 0, { caption: "the helper app", title: "Holiday helper", icon: "message", props: [{ key: "sources", value: "none" }] });
  s.infra("store", 0, 0, { caption: "vector database", title: "Chunk store", icon: "database", props: [{ key: "chunks", value: "0" }] });
  s.infra("rerank", 0, 0, { caption: "second look", title: "Reranker", icon: "scale", props: [{ key: "reads", value: "—" }] });
  s.infra("llm", 0, 0, { caption: "writes the answer", title: "Language model", icon: "brain", props: [{ key: "has read", value: "public web" }] });
  s.edge("docs-cutter", "docs", "cutter", { label: "text" });
  s.edge("cutter-store", "cutter", "store", { label: "chunks" });
  s.edge("asha-app", "asha", "app", { label: "chat" });
  s.edge("app-store", "app", "store", { label: "search" });
  s.edge("app-rerank", "app", "rerank", { label: "pick the best" });
  s.edge("app-llm", "app", "llm", { label: "prompt" });

  s.mem("the rule", "in HR-12, page 9", "ref");
  s.step({
    title: "An open-book exam",
    narrative: "A language model has read much of the public web, but **not your company's rules**. RAG gives it the right page to read just before it answers.",
    insight: "RAG stands for *retrieval augmented generation*: look it up, add it to the prompt, then write.",
    code: "docs",
    active: ["docs", "llm"],
  });

  s.prop("cutter", "chunks", total, badChunks ? "danger" : "accent");
  if (badChunks) s.mem("chunk 311", "…carry over up to 5 days", "error").mem("chunk 312", "if your manager agrees…", "error");
  else s.mem("chunk HR-12 §4", "up to 5 days, if your manager agrees", "new");
  s.step({
    title: badChunks ? "Cut too small" : "Cut the pages into chunks",
    narrative: badChunks
      ? "This time every page is cut after 50 words, no matter what. The holiday rule breaks **in the middle**: *“up to 5 days”* in one chunk, *“if your manager agrees”* in the next."
      : "Whole documents are too long to hand over each time. So a job cuts them into **chunks** of a few hundred words, along headings and paragraphs.",
    insight: badChunks ? "A chunk must make sense on its own. Half a rule is worse than no rule." : "Too small and a chunk loses its meaning, too big and the answer hides in a lot of text.",
    code: "chunk",
    active: ["docs", "cutter"],
    packet: { edge: "docs-cutter", label: "40 pages" },
  });

  s.prop("store", "chunks", total, "success");
  s.mem("each chunk has", "numbers, source, who may read it", "ref");
  s.step({
    title: "Store them by meaning",
    narrative: "An embedding model turns each chunk into numbers that stand for its meaning. The store keeps those numbers with the text, the **source** and **who may read it**.",
    insight: "All this happens once, before anyone asks. Only a changed page has to be done again.",
    code: "index",
    active: ["cutter", "store"],
    packet: { edge: "cutter-store", label: "chunk" },
    traffic: [0.2, 0.4, 0.6].map((delay) => ({ edge: "cutter-store", label: "chunk", delay })),
  });

  s.mem("question", QUESTION, "new");
  s.step({
    title: "Asha asks a question",
    narrative: `Asha types: *“${QUESTION}”* The exam starts, and the book is ready on the table.`,
    insight: "The app doesn't send this straight to the model. First it opens the book.",
    code: "ask",
    active: ["asha", "app"],
    packet: { edge: "asha-app", label: "carry over?" },
  });

  s.prop("app", "sources", "20 maybe", "accent");
  s.step({
    title: "Search for chunks that might help",
    narrative: `The app gets the **20 closest** of ${total} chunks. It searches by meaning *and* by exact words, and skips pages Asha isn't allowed to read.`,
    insight: "Using both searches is called *hybrid search*. Meaning finds “leave” for “holidays”, and words find codes such as “HR-12”.",
    code: "search",
    active: ["app", "store"],
    packet: { edge: "app-store", label: "closest to this?" },
    traffic: [{ edge: "app-store", label: "20 chunks", tone: "success", reverse: true, delay: 0.6 }],
  });

  s.prop("rerank", "reads", "20 → keeps 3", "accent").prop("app", "sources", "best 3", "success");
  s.step({
    title: "Take a second look, keep the best 3",
    narrative: "A small extra model, the **reranker**, reads the question together with each chunk and scores how well it fits. Only the best 3 stay.",
    insight: "The first search is fast but rough. A careful look at 20 chunks is cheap, at thousands it would be slow.",
    code: "rerank",
    active: ["app", "rerank"],
    packet: { edge: "app-rerank", label: "20 chunks" },
    traffic: [{ edge: "app-rerank", label: "best 3", tone: "success", reverse: true, delay: 0.6 }],
  });

  s.prop("llm", "has read", "web + 3 chunks", "accent");
  s.mem("rule in the prompt", "answer only from the sources", "ref");
  s.step({
    title: "Put the pages next to the question",
    narrative: "The prompt now holds the 3 chunks, the question and one rule: **answer only from these sources**, and say so if the answer isn't there.",
    insight: "The model learns nothing for good. It reads the page once, for this answer.",
    code: "prompt",
    active: ["app", "llm"],
    packet: { edge: "app-llm", label: "question + 3" },
  });

  s.prop("asha", "knows", badChunks ? "5 days" : "5 days, ask first", badChunks ? "danger" : "success");
  s.mem("answer", badChunks ? "5 days [chunk 311]" : "5 days, if manager agrees [HR-12 §4]", badChunks ? "error" : "new");
  s.metric("answer", badChunks ? "half true" : "right, with source", { tone: badChunks ? "danger" : "success" });
  s.step({
    title: badChunks ? "Half a rule, half an answer" : "An answer with its source",
    narrative: badChunks
      ? "*“Yes, up to 5 days.”* It sounds fine, but the condition was in the other chunk. Asha **never asks her manager**, and loses her days."
      : "*“Yes, up to 5 days, if your manager agrees [HR-12 §4].”* Asha can click the source and read the rule herself.",
    insight: badChunks ? "The model did its job with what it got. Fix the cutting: follow paragraphs, and let chunks overlap a little." : "Sources make trust possible: a wrong answer can be spotted, and traced to a page.",
    code: "answer",
    active: ["asha", "app", "llm"],
    packet: { edge: "app-llm", label: "up to 5 days", tone: badChunks ? "warning" : "success", reverse: true },
    traffic: [{ edge: "asha-app", label: badChunks ? "5 days" : "5 days [HR-12]", tone: badChunks ? "warning" : "success", reverse: true, delay: 0.7 }],
  });

  if (changed) {
    s.prop("docs", "pages", "40, 1 changed", "warning").prop("cutter", "chunks", "1 again", "accent");
    if (badChunks) s.mem("chunk 311", "…carry over up to 8 days", "error");
    else s.mem("chunk HR-12 §4", "up to 8 days, if your manager agrees", "new");
    s.step({
      title: "HR changes the rule",
      narrative: "The limit goes from 5 to **8 days**. The page is saved, only its chunk is cut and embedded again, and the old one is deleted.",
      insight: "The model isn't touched at all. That's why RAG suits facts that change.",
      code: "update",
      active: ["docs", "cutter", "store"],
      packet: { edge: "docs-cutter", label: "HR-12 changed" },
      traffic: [{ edge: "cutter-store", label: "replace 1 chunk", tone: "success", delay: 0.6 }],
    });
    s.prop("asha", "knows", badChunks ? "8 days" : "8 days, ask first", badChunks ? "danger" : "success");
    s.mem("answer", badChunks ? "8 days [chunk 311]" : "8 days, if manager agrees [HR-12 §4]", badChunks ? "error" : "new");
    s.step({
      title: badChunks ? "Up to date, but still half a rule" : "The next answer is up to date",
      narrative: badChunks
        ? "Asha asks again and gets the new number: **8 days**. The condition is still missing, because it's still in the other chunk."
        : "Asha asks again, and the search now finds the new text: up to **8 days**, if her manager agrees.",
      insight: "If you forget to delete the old chunk, both turn up, and the model has to guess which one is true.",
      code: "answer",
      active: ["asha", "app", "store", "llm"],
      packet: { edge: "asha-app", label: "carry over?" },
      traffic: [
        { edge: "app-store", label: "8 days", tone: "success", reverse: true, delay: 0.35 },
        { edge: "app-llm", label: "prompt", delay: 0.6 },
        { edge: "asha-app", label: "8 days", tone: "success", reverse: true, delay: 1 },
      ],
    });
  }

  if (missing) {
    s.prop("app", "sources", "none fit", "warning");
    s.mem("question", "Can I bring my dog to the office?", "new");
    s.step({
      title: "A question the book can't answer",
      narrative: "Asha asks: *“Can I bring my dog to the office?”* The search always returns *something*, but the reranker gives every chunk a **low score**.",
      insight: "“Closest” isn't the same as “close”. Without a minimum score, the model gets pages about sick days and does its best.",
      code: "rerank",
      active: ["app", "store", "rerank"],
      packet: { edge: "app-store", label: "dog, office?" },
      traffic: [
        { edge: "app-store", label: "20 chunks", tone: "warning", reverse: true, delay: 0.35 },
        { edge: "app-rerank", label: "20 chunks", delay: 0.6 },
        { edge: "app-rerank", label: "none fit", tone: "warning", reverse: true, delay: 1 },
      ],
    });
    s.prop("asha", "knows", "ask HR", "success");
    s.mem("answer", "not in our documents", "new");
    s.metric("answer", "honest “not found”", { tone: "success" });
    s.step({
      title: "“I can't find that”",
      narrative: "The helper replies: *“I can't find this in our documents. Please ask HR.”* It also notes the question, so HR can add a page.",
      insight: "An honest “I don't know” keeps people's trust. One invented rule can lose it.",
      code: "missing",
      active: ["asha", "app"],
      packet: { edge: "asha-app", label: "not found", tone: "success", reverse: true },
    });
  }

  const [found, faithful] = badChunks ? ["31 of 50", "29 of 31"] : ["47 of 50", "45 of 47"];
  s.metric("right chunk found", found, { tone: badChunks ? "danger" : "success", bar: badChunks ? 0.62 : 0.94 }).metric("answer fits source", faithful, { tone: "success", bar: 0.95 });
  s.step({
    title: "Test the two halves apart",
    narrative: `With 50 real questions, check two things. Did the search find the right chunk? **${found}**. When it did, does the answer say what the chunk says? **${faithful}**.`,
    insight: badChunks ? "The model is fine, the search is not. Now you know that a better model wouldn't help." : "A bad answer has two possible causes, and each needs a different fix.",
    code: "measure",
    active: ["store", "llm"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("asha", 0, 0, { caption: "employee", title: "Asha", icon: "user", props: [{ key: "unused days", value: "10" }] });
  s.infra("app", 0, 0, { caption: "the helper app", title: "Holiday helper", icon: "message", props: [{ key: "sources", value: "none" }] });
  s.infra("llm", 0, 0, { caption: "writes the answer", title: "Language model", icon: "brain", props: [{ key: "has read", value: "public web" }] });
  s.infra("docs", 0, 0, { caption: "company pages", title: "Holiday rules", icon: "book", props: [{ key: "limit", value: "5 days" }, { key: "read by model", value: "never" }] });
  s.edge("asha-app", "asha", "app", { label: "chat" });
  s.edge("app-llm", "app", "llm", { label: "question only", variant: "chaos" });

  s.mem("question", QUESTION, "ref");
  s.step({
    title: "Asha asks the model directly",
    narrative: "Asha wants to carry 10 unused days into next year. The app sends her question to the model, and **nothing else**.",
    insight: "It's an exam without the book.",
    code: "ask",
    active: ["asha", "app", "llm"],
    packet: { edge: "asha-app", label: "carry over?" },
    traffic: [{ edge: "app-llm", label: "carry over?", delay: 0.6 }],
  });

  s.step({
    title: "The rule is in a file it never saw",
    narrative: "The limit is **5 days**. It's written in the company's own pages, which were never part of the model's training.",
    insight: "The model doesn't know that it doesn't know.",
    code: "secret",
    active: ["docs"],
  });

  s.mem("seen most often", "10 days (other companies)", "error");
  s.step({
    title: "So it writes what sounds likely",
    narrative: "Many companies on the web allow 10 days, so *“10 days”* is the most likely next words. The model picks **likely**, not **true**.",
    insight: "This is called a *hallucination*: a made-up answer that reads just like a real one.",
    code: "guess",
    active: ["llm"],
  });

  s.prop("asha", "believes", "10 days", "danger");
  s.metric("answer", "wrong", { tone: "danger" }).metric("source", "none", { tone: "danger" });
  s.step({
    title: "Wrong, and very sure of itself",
    narrative: "*“Yes! You can carry over up to 10 days.”* It's friendly and clear, and there's **no source** to check.",
    insight: "Nothing in the answer tells Asha that it was a guess.",
    code: "sure",
    active: ["asha", "app", "llm"],
    packet: { edge: "app-llm", label: "10 days!", tone: "danger", reverse: true },
    traffic: [{ edge: "asha-app", label: "10 days!", tone: "danger", reverse: true, delay: 0.6 }],
  });

  s.prop("asha", "unused days", "5 kept, 5 lost", "danger");
  s.metric("days lost", "5", { tone: "danger", bar: 0.5 });
  s.step({
    title: "In January, five days are gone",
    narrative: "Asha saved all 10 days. HR accepts **5**, and the other 5 are lost. Nobody at the company uses the helper after that.",
    insight: "A better model would still not know this rule. It has to be shown the page.",
    code: "lose",
    active: ["asha", "docs"],
  });
  return s.steps;
}

export const rag: PatternDefinition = {
  ...lessonInfo("rag"),
  intent: "Find the right pages first and put them next to the question, so the model answers from your documents and names its source.",
  controls: [
    { type: "toggle", key: "changed", label: "A rule changes", icon: "doc" },
    { type: "toggle", key: "missing", label: "Not in the documents", icon: "search" },
    { type: "toggle", key: "badChunks", label: "Chunks cut too small", icon: "minimize" },
  ],
  defaultConfig: { changed: false, missing: false, badChunks: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/rag"),
  anti: { title: "Ask the model alone", build: buildAnti },
  guide: {
    useWhen: [
      "Answers are in **your own documents**: company rules, help pages, contracts, product manuals.",
      "The facts change often, and a new version must count right away.",
      "People need to **check the source**, or may only see some of the documents.",
    ],
    avoidWhen: [
      "Everything fits into the prompt, for example one short handbook. Put all of it in and skip the search.",
      "The question needs *all* the data, such as “how many days did everyone take?”. That's a database query.",
      "You want to change the model's style or format, not its facts. Better instructions or fine-tuning fit that.",
    ],
    related: [
      { id: "vectorDb", note: "Finds the closest chunks quickly, even among millions." },
      { id: "embeddings", note: "Turns questions and chunks into numbers that can be compared by meaning." },
      { id: "prompts", note: "The last step is a prompt: sources, question and a clear rule." },
    ],
  },
  interview: {
    pitch:
      "RAG is an **open-book exam** for a language model. Before anyone asks, I cut the documents into chunks, embed them and store them with their source. For each question I search for the closest chunks, rerank them, and put the best few into the prompt with the rule *answer only from these*. The model replies with sources, or says it can't find the answer. When a document changes, I update its chunks and leave the model alone.",
    followUps: [
      {
        level: "beginner",
        q: "Why not just train the model on our documents?",
        a: "Training is slow and has to be repeated for every change, the model can still mix facts up, and it can't name its source. RAG shows the current page for each question. Fine-tuning is for *how* a model answers, RAG is for *what* it knows.",
      },
      {
        level: "beginner",
        q: "Does RAG stop made-up answers?",
        a: "It makes them much rarer, but not impossible. The model can still misread a chunk or add something. So ask for sources, allow “I don't know”, and check a sample of the answers.",
      },
      {
        level: "experienced",
        q: "How do you choose the chunk size?",
        a: "Start with a few hundred words, cut along headings and paragraphs, and add a small overlap. Then measure: does the search find the right chunk for real questions? If chunks don't make sense on their own, add the document title or a short summary to each.",
      },
      {
        level: "experienced",
        q: "What do hybrid search and reranking add?",
        a: "Search by meaning misses exact things like product codes, and search by words misses other ways to say it. Hybrid search runs both and merges the lists. A reranker then reads each candidate together with the question, which is slower but much more exact, so you use it only on the first 20 to 150.",
      },
      {
        level: "experienced",
        q: "Users say the answers are bad. Where do you look first?",
        a: "At the search. Take the failing questions and check whether the right chunk was among the results. If it wasn't, fix the chunks or the search. If it was and the answer is still wrong, fix the prompt or the model.",
      },
      {
        level: "senior",
        q: "How do you make sure people don't see documents they aren't allowed to read?",
        a: "Store the access rights with each chunk and filter **in the search**, using the rights of the person who asks. Never leave it to the prompt: once a secret is in there, the model may repeat it. Rights must be updated as quickly as the documents are.",
      },
      {
        level: "senior",
        q: "Prompts can be very long now. Do we still need RAG?",
        a: "For a small set of documents, no: put them all in, and cache that part of the prompt. For large sets, yes. You pay for every token on every question, long prompts are slower, a model can overlook things in them, and you still need access rights and sources.",
      },
    ],
    tradeoffs: [
      "RAG keeps facts fresh and shows sources, but you now run a search system that must be kept up to date.",
      "More chunks in the prompt miss less, but cost more and can distract the model.",
      "Reranking finds better chunks and adds a little time to every question.",
    ],
    numbers: [
      "Chunks: often a few hundred tokens",
      "Search 20–150 candidates, keep the best 3–20",
      "A few hundred pages may fit in one prompt: try that first",
    ],
  },
  refactor: [
    {
      title: "Cut the documents into chunks",
      narrative: "Read the company pages, cut them along paragraphs, and turn each chunk into numbers.",
      insight: "Fixes “a file it never saw”: the rules can now be searched.",
      code: "chunk",
      add: ["cutter", "before"],
      wire: ["docs-cutter"],
    },
    {
      title: "Keep them in a store",
      narrative: "Save each chunk with its source and who may read it.",
      insight: "A changed page only replaces its own chunks. The model stays the same.",
      code: "index",
      add: ["store"],
      wire: ["cutter-store"],
    },
    {
      title: "Search before you answer",
      narrative: "For every question, get the closest chunks and let a reranker keep the best 3.",
      insight: "The model reads three good chunks instead of guessing.",
      code: "search",
      add: ["app", "rerank"],
      wire: ["app-store", "app-rerank"],
    },
    {
      title: "Answer only from the sources",
      narrative: "Send chunks, question and the rule together, and ask for the source of every fact.",
      insight: "Fixes “sure but wrong”: Asha can check, and “not found” is a fine answer.",
      code: "prompt",
      cut: ["app-llm"],
      add: ["llm"],
      wire: ["app-llm"],
    },
  ],
};
