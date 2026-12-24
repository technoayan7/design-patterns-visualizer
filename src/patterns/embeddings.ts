import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

const PAGES = [
  { id: "dog", title: "Caring for your dog", icon: "doc", place: "8, 1, 4" },
  { id: "pay", title: "Pay an invoice", icon: "card", place: "0, 5, 0" },
  { id: "river", title: "Walks by the river", icon: "signpost", place: "0, 0, 5" },
] as const;

/** Scores in page order; the best one is lit. */
function score(s: Scene, values: [string, string, string], best: number | null, tone: Tone = "success") {
  PAGES.forEach((p, i) => s.prop(p.id, "score", values[i], i === best ? tone : undefined));
}

function answers(values: [string, string, string], best: number | null, tone: Tone = "success") {
  return PAGES.map((p, i) => ({ edge: `search-${p.id}`, label: values[i], reverse: true, tone: i === best ? tone : ("neutral" as const), delay: 0.55 + i * 0.12 }));
}

function build(config: PatternConfig): SimStep[] {
  const two = readBool(config, "two");
  const mix = readBool(config, "mix");
  const exact = readBool(config, "exact");
  const s = new Scene();

  s.infra("you", 0, 0, { caption: "you", title: "Search box", icon: "user", props: [{ key: "text", value: "—" }, { key: "finds", value: "—" }] });
  s.infra("search", 0, 0, { caption: "help center", title: "Search", icon: "search", props: [{ key: "looks for", value: "—" }] });
  s.infra("model", 0, 0, { caption: "embedding model", title: "Text to numbers", icon: "brain", props: [{ key: "gives", value: "—" }] });
  for (const p of PAGES) s.infra(p.id, 0, 0, { caption: "help page", title: p.title, icon: p.icon, props: [{ key: "place", value: "—" }] });
  s.group("map", { title: "Help pages on the map", members: PAGES.map((p) => p.id), icon: "target" });
  s.edge("you-search", "you", "search");
  s.edge("search-model", "search", "model", { label: "text in" });
  for (const p of PAGES) s.edge(`search-${p.id}`, "search", p.id);

  s.mem("three numbers", "animal, money, outdoors (made up)", "ref");
  s.step({
    title: "Give every meaning a place on a map",
    narrative: "On a map, two numbers say where a city is, and near cities have similar numbers. An **embedding** does this for meaning: a list of numbers that says where a text belongs.",
    insight: "We use 3 made-up numbers so you can follow the sums. Real models give hundreds or thousands, and nobody can name what each one means.",
    code: "map",
    active: ["dog", "pay", "river"],
  });

  s.prop("model", "gives", "3 lists of numbers");
  s.step({
    title: "Turn each help page into numbers",
    narrative: "The search sends each page to an **embedding model**. It was trained on huge amounts of text, so it puts texts with a similar meaning close together.",
    insight: "It doesn't write an answer. Text goes in, and one list of numbers comes out, always equally long.",
    code: "embed",
    active: ["search", "model"],
    packet: { edge: "search-model", label: "3 pages" },
    traffic: PAGES.map((p, i) => ({ edge: "search-model", label: p.place, tone: "success" as const, reverse: true, delay: 0.5 + i * 0.2 })),
  });

  for (const p of PAGES) s.prop(p.id, "place", p.place, "accent");
  s.metric("pages on the map", "3");
  s.step({
    title: "Save the numbers next to the pages",
    narrative: "The dog page gets `8, 1, 4`: very *animal*, a little *money*, some *outdoors*. The invoice page is all *money*: `0, 5, 0`.",
    insight: "This work is done once per page, before anybody searches. Only a changed page needs it again.",
    code: "save",
    active: ["search", "dog", "pay", "river"],
    packet: { edge: "search-dog", label: "8, 1, 4", tone: "success" },
    traffic: [
      { edge: "search-pay", label: "0, 5, 0", tone: "success", delay: 0.2 },
      { edge: "search-river", label: "0, 0, 5", tone: "success", delay: 0.4 },
    ],
  });

  s.prop("you", "text", "puppy", "accent").prop("search", "looks for", "puppy");
  s.step({
    title: "You search for “puppy”",
    narrative: "You type `puppy`. No page contains that word: the dog page only says *dog*.",
    insight: "People rarely use the same words as the person who wrote the page.",
    code: "query",
    active: ["you", "search"],
    packet: { edge: "you-search", label: "puppy" },
  });

  s.prop("model", "gives", "4, 0, 3", "accent").prop("search", "looks for", "4, 0, 3", "accent");
  s.mem("puppy", "4, 0, 3", "new");
  s.step({
    title: "Your question gets a place too",
    narrative: "The search sends `puppy` to the **same** model and gets `4, 0, 3`: an animal that likes to be outdoors.",
    insight: "Question and pages are now points on the same map, so you can measure how near they are.",
    code: "ask",
    active: ["search", "model"],
    packet: { edge: "search-model", label: "puppy" },
    traffic: [{ edge: "search-model", label: "4, 0, 3", tone: "success", reverse: true, delay: 0.7 }],
  });

  s.prop("dog", "score", "0.98", "success");
  s.mem("puppy × dog page", "4×8 + 0×1 + 3×4 = 44", "value").mem("their lengths", "5 and 9 → 5 × 9 = 45", "value").mem("score", "44 / 45 = 0.98", "new");
  s.metric("best score", "0.98", { tone: "success", bar: 0.98 });
  s.step({
    title: "Compare it with the dog page",
    narrative: "Multiply the numbers pair by pair and add them up: **44**. Divide by both lengths, 5 × 9 = 45. The score is **0.98**, and 1 is the highest possible.",
    insight: "This is **cosine similarity**. It asks if two arrows point the same way, so a long page and a short word can still match.",
    code: "cosine",
    active: ["search", "dog"],
    packet: { edge: "search-dog", label: "4, 0, 3" },
    traffic: [{ edge: "search-dog", label: "0.98", tone: "success", reverse: true, delay: 0.7 }],
  });

  score(s, ["0.98", "0.00", "0.60"], 0);
  s.free("puppy × dog page").free("their lengths").free("score").mem("scores", "0.98, 0.00, 0.60", "value");
  s.step({
    title: "Compare it with the others",
    narrative: "The river page gets **0.60**: puppies are outdoors too. The invoice page gets **0.00**: it has nothing in common with a puppy.",
    insight: "Only the order counts. Real models rarely give 0, and what counts as a good score is different for each one.",
    code: "compare",
    active: ["search", "dog", "pay", "river"],
    packet: { edge: "search-pay", label: "4, 0, 3" },
    traffic: [
      { edge: "search-river", label: "4, 0, 3", delay: 0.15 },
      { edge: "search-pay", label: "0.00", tone: "neutral", reverse: true, delay: 0.6 },
      { edge: "search-river", label: "0.60", tone: "neutral", reverse: true, delay: 0.75 },
    ],
  });

  s.prop("you", "finds", "the dog page", "success");
  s.step({
    title: "The nearest page wins",
    narrative: "You see *Caring for your dog* first, although the word `puppy` isn't in it.",
    insight: "The same trick finds similar products, groups support tickets, and picks the pages an AI should read before it answers.",
    code: "best",
    active: ["search", "you"],
    packet: { edge: "you-search", label: "the dog page", tone: "success", reverse: true },
  });

  if (two) {
    s.prop("you", "text", "bank").prop("you", "finds", "money or river?", "warning").prop("search", "looks for", "0, 3, 3", "accent").prop("model", "gives", "0, 3, 3", "accent");
    score(s, ["0.39", "0.71", "0.71"], null);
    s.prop("pay", "score", "0.71", "warning").prop("river", "score", "0.71", "warning");
    s.free("puppy").mem("bank", "0, 3, 3", "new").mem("scores", "0.39, 0.71, 0.71", "value");
    s.metric("best score", "0.71, twice", { tone: "warning", bar: 0.71 });
    s.step({
      title: "One word, two meanings",
      narrative: "`bank` can hold your money or be the side of a river. Alone, it lands **in the middle**: both pages score **0.71**.",
      insight: "The model has only this one word to go on, so it can't know which one you mean.",
      code: "query",
      active: ["you", "search", "pay", "river"],
      packet: { edge: "you-search", label: "bank" },
      traffic: answers(["0.39", "0.71", "0.71"], null),
    });
    s.prop("you", "text", "a seat on the river bank").prop("you", "finds", "the river page", "success").prop("search", "looks for", "0, 5, 12", "accent").prop("model", "gives", "0, 5, 12", "accent");
    score(s, ["0.45", "0.38", "0.92"], 2);
    s.mem("scores", "0.45, 0.38, 0.92", "value").free("bank").mem("the whole question", "0, 5, 12", "new");
    s.metric("best score", "0.92", { tone: "success", bar: 0.92 });
    s.step({
      title: "The other words make it clear",
      narrative: "Now you type `a seat on the river bank`. The model reads the whole text, so the place moves outdoors. The river page wins with **0.92**.",
      insight: "Older methods gave each word one fixed place. Models today look at the words around it.",
      code: "meaning",
      active: ["you", "search", "river"],
      packet: { edge: "you-search", label: "…river bank" },
      traffic: answers(["0.45", "0.38", "0.92"], 2),
    });
  }

  if (mix) {
    s.patchInfra("model", { caption: "a newer model" });
    s.prop("you", "text", "puppy").prop("you", "finds", "the invoice page", "danger").prop("search", "looks for", "0, 4, 3", "warning").prop("model", "gives", "0, 4, 3", "warning");
    score(s, ["0.36", "0.80", "0.60"], 1, "danger");
    s.free("the whole question").mem("puppy", "0, 4, 3 (new model)", "error").mem("pages", "still from the old model", "error").mem("scores", "0.36, 0.80, 0.60", "error");
    s.metric("best score", "0.80, wrong", { tone: "danger", bar: 0.8 });
    s.step({
      title: "Someone switches to a newer model",
      narrative: "The new model draws **another map**: here *money* and *animal* have swapped places. `puppy` is now `0, 4, 3`, and the invoice page wins with **0.80**.",
      insight: "There's no error, only bad results. Numbers from two models can't be compared, even if the lists are equally long.",
      code: "mix",
      active: ["search", "model", "pay"],
      packet: { edge: "search-model", label: "puppy" },
      traffic: [{ edge: "search-model", label: "0, 4, 3", tone: "warning", reverse: true, delay: 0.4 }, ...answers(["0.36", "0.80", "0.60"], 1, "danger")],
    });
    s.prop("dog", "place", "1, 8, 4", "accent").prop("pay", "place", "5, 0, 0", "accent").prop("river", "place", "0, 0, 5", "accent").prop("you", "finds", "the dog page", "success");
    s.group("map", { title: "Pages on the new map", members: PAGES.map((p) => p.id), icon: "target" });
    score(s, ["0.98", "0.00", "0.60"], 0);
    s.mem("three numbers", "money, animal, outdoors (new order)", "ref").mem("puppy", "0, 4, 3 (new model)", "value").mem("pages", "all from the new model", "new").mem("scores", "0.98, 0.00, 0.60", "value");
    s.metric("best score", "0.98", { tone: "success", bar: 0.98 });
    s.step({
      title: "Send all pages through the new model",
      narrative: "Every page gets new numbers, and `puppy` finds the dog page again. Until that's finished, searches keep using the old model and the old numbers.",
      insight: "With millions of pages this costs time and money, so save the model's name next to every list of numbers.",
      code: "redo",
      active: ["search", "model", "dog", "pay", "river"],
      packet: { edge: "search-model", label: "all 3 pages" },
      traffic: [
        { edge: "search-dog", label: "1, 8, 4", tone: "success", delay: 0.5 },
        { edge: "search-pay", label: "5, 0, 0", tone: "success", delay: 0.6 },
        { edge: "search-river", label: "0, 0, 5", tone: "success", delay: 0.7 },
      ],
    });
  }

  if (exact) {
    // 2, 2, 1 is the same place on the old and the new map, so this also holds after "Mix two models".
    const place = "2, 2, 1";
    s.prop("you", "text", "form F-12").prop("you", "finds", "the dog page", "danger").prop("search", "looks for", place, "accent").prop("model", "gives", place, "accent");
    score(s, ["0.81", "0.67", "0.33"], 0, "danger");
    s.free("puppy").free("the whole question").mem("form F-12", `${place} (no clear place)`, "error").mem("scores", "0.81, 0.67, 0.33", "error");
    s.metric("best score", "0.81, wrong", { tone: "danger", bar: 0.81 });
    s.step({
      title: "Codes and names have no clear place",
      narrative: "You need `form F-12`. The model doesn't know what F-12 is, so it lands somewhere in the middle, and the dog page wins with **0.81**.",
      insight: "Order numbers, error codes and rare names say little about meaning. This is where embeddings are weak.",
      code: "query",
      active: ["you", "search", "dog"],
      packet: { edge: "you-search", label: "form F-12" },
      traffic: answers(["0.81", "0.67", "0.33"], 0, "danger"),
    });
    s.prop("pay", "has the word", "F-12", "success").prop("you", "finds", "the invoice page", "success").prop("search", "looks for", "F-12 + meaning", "accent");
    s.mem("exact word", "F-12 is on the invoice page", "new");
    s.metric("best score", "exact match", { tone: "success", bar: 1 });
    s.step({
      title: "Use both kinds of search",
      narrative: "An ordinary word search finds `F-12` in the text of the invoice page. The search runs both ways and combines the two lists.",
      insight: "This is called **hybrid search**. Words are best for exact things, embeddings for everything people say in their own way.",
      code: "exact",
      active: ["search", "pay", "you"],
      packet: { edge: "search-pay", label: "has “F-12”?" },
      traffic: [
        { edge: "search-pay", label: "yes", tone: "success", reverse: true, delay: 0.5 },
        { edge: "you-search", label: "invoice page", tone: "success", reverse: true, delay: 0.85 },
      ],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("you", 0, 0, { caption: "you", title: "Search box", icon: "user", props: [{ key: "text", value: "dog" }, { key: "finds", value: "—" }] });
  s.infra("search", 0, 0, { caption: "compares words", title: "Search", icon: "search", props: [{ key: "looks for", value: "—" }] });
  s.infra("same", 0, 0, { caption: "written by hand", title: "Same-word list", icon: "doc", props: [{ key: "entries", value: "0" }] });
  for (const p of PAGES) s.infra(p.id, 0, 0, { caption: "help page", title: p.title, icon: p.icon, props: [{ key: "has the word", value: "—" }] });
  s.edge("you-search", "you", "search");
  s.edge("search-same", "search", "same", { variant: "chaos" });
  for (const p of PAGES) s.edge(`search-${p.id}`, "search", p.id);
  const has = (a: string, b: string, c: string) => [a, b, c].forEach((v, i) => s.prop(PAGES[i].id, "has the word", v, v === "no" ? "danger" : "success"));

  has("dog", "no", "no");
  s.prop("search", "looks for", "dog").prop("you", "finds", "the dog page", "success");
  s.mem("rule", "show pages that contain the word", "ref");
  s.metric("searches that find something", "100%", { tone: "success", bar: 1 });
  s.step({
    title: "Look for the word itself",
    narrative: "The search shows every page that contains your word. `dog` is on the dog page, so you find it.",
    insight: "It's simple, fast and easy to explain. In a demo it looks finished.",
    code: "match",
    active: ["you", "search", "dog"],
    packet: { edge: "you-search", label: "dog" },
    traffic: [{ edge: "search-dog", label: "dog?", delay: 0.4 }, { edge: "search-dog", label: "yes", tone: "success", reverse: true, delay: 0.8 }],
  });

  has("no", "no", "no");
  s.prop("you", "text", "puppy").prop("search", "looks for", "puppy").prop("you", "finds", "nothing", "danger");
  s.metric("searches that find something", "50%", { tone: "warning", bar: 0.5 });
  s.step({
    title: "The right page, the wrong word",
    narrative: "Now someone types `puppy`. The page they need exists, but it says *dog*. The result is **nothing found**.",
    insight: "To this search, `puppy` and `dog` are as different as `puppy` and `invoice`.",
    code: "none",
    active: ["you", "search", "dog", "pay", "river"],
    packet: { edge: "you-search", label: "puppy" },
    traffic: PAGES.map((p, i) => ({ edge: `search-${p.id}`, label: "no", tone: "danger" as const, reverse: true, delay: 0.5 + i * 0.12 })),
  });

  has("dog", "no", "no");
  s.prop("same", "entries", "1: puppy = dog", "warning").prop("you", "finds", "the dog page", "success");
  s.mem("puppy", "= dog", "value");
  s.metric("searches that find something", "67%", { tone: "warning", bar: 0.67 });
  s.step({
    title: "Someone adds the word by hand",
    narrative: "After a complaint, a colleague writes a rule: `puppy` means `dog`. Now it works, for this one word.",
    insight: "A list like this helps with a few special terms, but it only knows the words you've already missed.",
    code: "synonym",
    active: ["search", "same", "dog"],
    packet: { edge: "search-same", label: "puppy?" },
    traffic: [{ edge: "search-same", label: "= dog", tone: "warning", reverse: true, delay: 0.5 }, { edge: "search-dog", label: "dog?", delay: 0.8 }],
  });

  has("no", "no", "no");
  s.prop("same", "entries", "1,200 and growing", "danger").prop("you", "text", "pup, doggy, bill, perro").prop("search", "looks for", "pup, doggy…").prop("you", "finds", "nothing", "danger");
  s.mem("missing", "pup, doggy, bill, perro…", "error");
  s.metric("searches that find something", "60%", { tone: "danger", bar: 0.6 });
  s.step({
    title: "The list never ends",
    narrative: "Then come `pup`, `doggy`, `bill`, and `perro` from a Spanish customer. After a year the list has 1,200 rules, and 4 of 10 searches still find nothing.",
    insight: "People find new words faster than you can write rules. They think you don't have the page, and leave.",
    code: "endless",
    active: ["you", "search", "same"],
    packet: { edge: "you-search", label: "pup", tone: "danger" },
    traffic: ["doggy", "bill", "perro"].map((label, i) => ({ edge: "you-search", label, tone: "danger" as const, delay: 0.25 * (i + 1) })),
  });
  return s.steps;
}

export const embeddings: PatternDefinition = {
  ...lessonInfo("embeddings"),
  intent: "Turn a text into a list of numbers that says where its meaning belongs, so texts that mean similar things sit close together and can be found by comparing numbers.",
  controls: [
    { type: "toggle", key: "two", label: "A word with two meanings", icon: "split" },
    { type: "toggle", key: "mix", label: "Mix two models", icon: "branch" },
    { type: "toggle", key: "exact", label: "Search for a code", icon: "hash" },
  ],
  defaultConfig: { two: false, mix: false, exact: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/embeddings"),
  anti: { title: "Search for the exact word", build: buildAnti },
  guide: {
    useWhen: [
      "**Search by meaning:** people ask in their own words, or in another language, if the model knows both.",
      "**Find similar things:** related products, duplicate tickets, songs for the same mood.",
      "**Give an AI the right pages:** pick the few texts that belong to a question, before it answers.",
    ],
    avoidWhen: [
      "You look for exact things, such as an order number, an error code or a name. An ordinary index is faster and always right.",
      "The question needs a rule or a sum, such as *orders above $100 from last week*. That's a job for a database query.",
      "You have twenty short pages. Reading or sending all of them may be simpler.",
    ],
    related: [
      { id: "vectorDb", note: "Where the numbers live when you have millions of them, and how to find the nearest ones fast." },
      { id: "tokens", note: "The step before: a text becomes tokens, and tokens are only numbers in a list, without meaning." },
      { id: "rag", note: "Uses this search to find the pages that a model reads before it answers." },
    ],
  },
  interview: {
    pitch:
      "An embedding is a list of numbers that says where a text belongs on a **map of meaning**. An embedding model makes it, and texts with a similar meaning get similar numbers. To search, I turn every page into numbers once, turn the question into numbers with the **same model**, and return the nearest pages, usually by **cosine similarity**. So *puppy* finds the page about dogs, although the word isn't in it.",
    followUps: [
      { level: "beginner", q: "What does cosine similarity measure?", a: "If two lists of numbers point in the same direction. 1 means the same direction, 0 means they have nothing in common. The length doesn't count, so a short question can match a long page." },
      { level: "beginner", q: "What does one of the numbers mean?", a: "Nothing you could name. In this lesson they are called animal, money and outdoors to make it easy, but a real model finds its own directions during training. Only all the numbers together place the text." },
      { level: "experienced", q: "Would you put a 50-page manual into one embedding?", a: "No. One list of numbers for 50 topics lands in the middle of all of them and matches nothing well. I'd cut it into parts of a few paragraphs, with a little overlap, and give each its own embedding and a link to its page." },
      { level: "experienced", q: "Search by meaning or by keyword?", a: "Both. Embeddings understand other words and languages, but they are weak with codes, names and numbers. Keyword search is the opposite. **Hybrid search** runs both and combines the lists." },
      { level: "experienced", q: "Dot product or cosine?", a: "If the model gives lists of length 1, and many do, both give the same result, and the dot product is quicker. Otherwise cosine ignores the length and the plain dot product doesn't. Use what the model's documentation recommends." },
      { level: "senior", q: "How do you switch to a better embedding model with millions of pages live?", a: "Numbers from two models can't be compared, unless the maker says they share one space. So I build a second index with the new model next to the old one, keep both up to date, and compare the results on real questions. Then I switch the searches over at once and delete the old index later." },
      { level: "senior", q: "How do you know that the search is good?", a: "I collect real questions with the pages that should come up, and measure how often the right page is in the top 5. I run this test for every change of the model, the way pages are cut, or the ranking. Looking at the scores alone doesn't help, because their scale differs from model to model." },
    ],
    tradeoffs: [
      "More numbers per text can be more exact, but they need more memory and every comparison takes longer. Many models let you choose a shorter list.",
      "Embeddings find other words with the same meaning, but always return something, even when no page fits. You need a limit or a second check.",
      "Preparing all pages first makes searching fast, but changed pages must be sent through the model again.",
    ],
    numbers: ["Typical length: 256 to 3,072 numbers per text", "1,024 numbers of 4 bytes are 4 KB, so 1 million texts need about 4 GB", "Cosine similarity goes from −1 to 1"],
  },
  refactor: [
    {
      title: "Let a model read the text",
      narrative: "The hand-written list goes. An embedding model turns text into numbers and already knows that *puppy* and *dog* are close.",
      insight: "It learned from more text than any team could write rules for.",
      code: "embed",
      cut: ["same"],
      add: ["model"],
      wire: ["search-model"],
    },
    {
      title: "Put every page on the map",
      narrative: "Each page is saved with its numbers. The word comparison is gone.",
      insight: "It's done once per page, so a search stays fast.",
      code: "save",
      add: ["dog", "pay", "river", "map"],
    },
    {
      title: "Put the question on the same map",
      narrative: "The question goes through the same model, and the search compares its numbers with the pages.",
      insight: "The same model for both sides is the one rule you must not break.",
      code: "cosine",
      add: ["search"],
    },
    {
      title: "Keep the word search for exact things",
      narrative: "Codes and names still go through an ordinary word search, and the two result lists are combined.",
      insight: "Each kind of search is strong where the other one is weak.",
      code: "exact",
    },
  ],
};
