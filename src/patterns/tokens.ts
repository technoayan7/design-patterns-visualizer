import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const TEXTS = ["common", "rare", "hindi"] as const;

/** What the tiny tokenizer in the code listing really does with each text. */
const EXAMPLES = {
  common: { text: "the chat", pieces: "the · c · h · at", ids: "257 99 104 258", count: 4 },
  rare: { text: "the hatchet", pieces: "the·h·at·c·h·e·t", ids: "257 104 258 99 104 101 116", count: 7 },
  hindi: { text: "टोपी", pieces: "12 single bytes", ids: "224 164 159 224 165 139 …", count: 12 },
};

function build(config: PatternConfig): SimStep[] {
  const kind = readString(config, "text", TEXTS, "common");
  const letters = readBool(config, "letters");
  const long = readBool(config, "long");
  const it = EXAMPLES[kind];
  const s = new Scene();

  s.infra("book", 0, 0, { caption: "text to learn from", title: "Practice text", icon: "book", props: [{ key: "words", value: "9" }, { key: "tokens", value: "—" }] });
  s.infra("you", 0, 0, { caption: "you", title: "Your message", icon: "user", props: [{ key: "text", value: it.text }] });
  s.infra("tok", 0, 0, { caption: "cuts text", title: "Tokenizer", icon: "split", props: [{ key: "pieces", value: "—" }] });
  s.infra("list", 0, 0, { caption: "all known pieces", title: "Piece list", icon: "hash", props: [{ key: "size", value: "—" }, { key: "newest", value: "—" }] });
  s.infra("model", 0, 0, { caption: "AI model", title: "The model", icon: "brain", props: [{ key: "sees", value: "—" }] });
  s.infra("bill", 0, 0, { caption: "you pay per token", title: "The bill", icon: "card", props: [{ key: "in", value: "—" }, { key: "out", value: "—" }] });
  s.edge("book-tok", "book", "tok", { label: "learn, once" });
  s.edge("you-tok", "you", "tok");
  s.edge("tok-list", "tok", "list", { label: "look up" });
  s.edge("tok-model", "tok", "model", { label: "numbers" });
  s.edge("model-bill", "model", "bill", { label: "count" });

  s.mem("message", it.text, "ref");
  s.step({
    title: "A model works with numbers, not letters",
    narrative: `You write \`${it.text}\`. Before the model can use it, a **tokenizer** cuts the text into pieces and swaps each piece for a number. The pieces are called **tokens**.`,
    insight: "Think of a box of LEGO. Common shapes are one ready-made brick, and everything else is built from small ones.",
    code: "cut",
    active: ["you", "tok"],
    packet: { edge: "you-tok", label: it.text },
  });

  s.prop("book", "tokens", "29").prop("list", "size", "256");
  s.metric("tokens", "29 (practice text)", { bar: 1 });
  s.mem("practice", "the ×4, then ×2, cat ×2, hat ×1", "ref");
  s.step({
    title: "How it learned: start with the smallest pieces",
    narrative: "Long before your message, the tokenizer read a lot of text. Ours has 9 words. At first every letter is its own piece, so that's **29 tokens**.",
    insight: "The first 256 pieces are the 256 possible bytes. They can spell any text in any language, so nothing is ever unknown.",
    code: "start",
    active: ["book", "tok", "list"],
    packet: { edge: "book-tok", label: "t h e t h e …" },
  });

  s.prop("book", "tokens", "23").prop("list", "size", "257").prop("list", "newest", "th = 256", "success");
  s.metric("tokens", "23 (practice text)", { bar: 23 / 29 });
  s.mem("t next to h", "6 times, the most common pair", "new");
  s.step({
    title: "Glue the most common pair together",
    narrative: "Which two neighbours appear most often? `t` and `h`, **6 times**. They become one new piece, `th`, with its own number: **256**.",
    insight: "Six pairs became six single pieces, so the same text now needs 6 fewer tokens. This is called **byte-pair encoding**.",
    code: "merge",
    active: ["tok", "list"],
    packet: { edge: "tok-list", label: "t + h → th", tone: "success" },
  });

  s.prop("book", "tokens", "10", "success").prop("list", "size", "261").prop("list", "newest", "cat = 260", "success");
  s.metric("tokens", "10 (practice text)", { bar: 10 / 29, tone: "success" });
  s.free("t next to h").mem("new pieces", "th, the, at, then, cat", "new");
  s.step({
    title: "Do it again and again",
    narrative: "Next come `the`, `at`, `then` and `cat`. The 29 tokens are now **10**. A real tokenizer repeats this about 100,000 times, on a huge pile of text.",
    insight: "Pieces that appear often become one token. Then the list is frozen: it doesn't learn from your messages.",
    code: "learn",
    active: ["book", "tok", "list"],
    packet: { edge: "tok-list", label: "th + e → the", tone: "success" },
    traffic: ["a + t → at", "the + n → then", "c + at → cat"].map((label, i) => ({ edge: "tok-list", label, tone: "success" as const, delay: 0.3 * (i + 1) })),
  });

  s.prop("tok", "pieces", it.pieces, "accent").free("new pieces").free("practice");
  s.mem("tokens", it.pieces, "value");
  s.metric("tokens", `${it.count} (your message)`, { tone: kind === "common" ? "accent" : "warning", bar: it.count / 12 });
  s.step({
    title: kind === "common" ? "Now cut your message" : kind === "rare" ? "A rare word falls into crumbs" : "The same word in Hindi",
    narrative: {
      common: "`the` is in the list, so it's **one** token. `chat` isn't, so it's built from smaller pieces: `c`, `h` and `at`. Together that's **4 tokens**.",
      rare: "`the` is one token. `hatchet` hardly ever appears, so nobody made a brick for it: it needs **6 tokens**, although it's one word.",
      hindi: "`टोपी` means *hat*. In English that's 2 tokens here (`h`, `at`). Our tokenizer never saw Hindi, so it falls back to single bytes: **12 tokens**.",
    }[kind],
    insight: {
      common: "As a rough guide for English, 4 tokens are about 3 words. Code, names and numbers often need more.",
      rare: "Names, product codes and typos cost more tokens than everyday words, for the same reason.",
      hindi: "Real tokenizers do learn some Hindi, but mostly English. So the same message often costs more tokens in other languages.",
    }[kind],
    code: "cut",
    active: ["you", "tok", "list"],
    packet: { edge: "you-tok", label: it.text },
    traffic: [
      { edge: "tok-list", label: kind === "hindi" ? "टोपी?" : "the?", delay: 0.45 },
      { edge: "tok-list", label: kind === "hindi" ? "not found" : "257", tone: kind === "hindi" ? "warning" : "success", reverse: true, delay: 0.85 },
    ],
  });

  s.prop("model", "sees", it.ids, "accent");
  s.mem("numbers", it.ids, "value");
  s.step({
    title: "Only the numbers go to the model",
    narrative: `The model gets \`${it.ids}\`. It never sees your letters.${kind === "hindi" ? "" : " For the model, `the` is just **257**."}`,
    insight: "Each model family has its own list, so the same text gives other numbers, and another count, in another model.",
    code: "numbers",
    active: ["tok", "model"],
    packet: { edge: "tok-model", label: it.ids.split(" ").slice(0, 4).join(" ") },
  });

  s.prop("model", "sends", "260", "success").prop("you", "answer", "cat", "success");
  s.step({
    title: "The answer comes back as numbers too",
    narrative: "The model produces one number at a time. The tokenizer looks each one up and turns it back into text: **260** is `cat`.",
    insight: "Nothing gets lost on the way. Putting the pieces back together gives exactly the same text.",
    code: "back",
    active: ["model", "tok", "you"],
    packet: { edge: "tok-model", label: "260", reverse: true, tone: "success" },
    traffic: [{ edge: "you-tok", label: "cat", reverse: true, tone: "success", delay: 0.6 }],
  });

  s.free("tokens").free("numbers").mem("message", "a longer question and its answer", "ref");
  s.prop("bill", "in", "1,000 · $0.002").prop("bill", "out", "500 · $0.005", "warning");
  s.metric("tokens", "1,500 (longer chat)", { bar: 1 }).metric("cost", "$0.007", { tone: "warning" });
  s.step({
    title: "You pay for every token, in and out",
    narrative: "Take a longer chat: **1,000** tokens in and **500** out. At $2 per million in and $10 per million out (for example), that's $0.002 + $0.005 = **$0.007**.",
    insight: "Tokens out usually cost several times more: your text is read in one go, but the answer needs a new run for every token.",
    code: "bill",
    active: ["model", "bill"],
    packet: { edge: "model-bill", label: "1,000 in" },
    traffic: [{ edge: "model-bill", label: "500 out", tone: "warning", delay: 0.4 }],
  });

  if (letters) {
    s.prop("you", "text", "letters in then?").prop("tok", "pieces", "then").prop("model", "sees", "259", "accent").prop("model", "sends", "“5”", "danger").prop("you", "answer", "5 (wrong)", "danger");
    s.metric("tokens", "1 (then)", { tone: "warning", bar: 0.25 });
    s.mem("message", "How many letters are in then?", "ref").mem("then", "one token: 259", "value");
    s.step({
      title: "Why it can miscount letters",
      narrative: "You ask how many letters are in `then`. For the model that word is one number, **259**. It can't look inside, so it guesses from memory: *5*.",
      insight: "It's like asking how many studs are under a LEGO brick when you only know the brick's number.",
      code: "numbers",
      active: ["you", "tok", "model"],
      packet: { edge: "tok-model", label: "… 259 …" },
      traffic: [{ edge: "tok-model", label: "“5”", tone: "danger", reverse: true, delay: 0.7 }],
    });
    s.prop("you", "text", "t h e n").prop("tok", "pieces", "t · h · e · n").prop("model", "sees", "116 104 101 110", "accent").prop("model", "sends", "“4”", "success").prop("you", "answer", "4", "success");
    s.metric("tokens", "4 (t h e n)", { tone: "success", bar: 1 });
    s.mem("then", "spelled out: 4 tokens", "new");
    s.step({
      title: "Spell it out, or let code count",
      narrative: "Write `t h e n` with spaces and every letter is its own token. Now the model can count them: **4**.",
      insight: "For exact counting and sums, let the model run a small program. Code sees the letters.",
      code: "numbers",
      active: ["you", "tok", "model"],
      packet: { edge: "tok-model", label: "116 104 101 110" },
      traffic: [{ edge: "tok-model", label: "“4”", tone: "success", reverse: true, delay: 0.7 }],
    });
  }

  if (long) {
    s.free("then");
    s.prop("you", "text", "file 5 + question").prop("tok", "pieces", "175,000 so far").prop("model", "sees", "175,000 of 200,000", "warning").prop("model", "sends", "an answer").prop("you", "answer", "fine", "success");
    s.patchInfra("model", { load: 0.875 });
    s.mem("message", "file 5 and a question", "ref").mem("chat so far", "5 turns × 35,000 = 175,000", "value");
    s.metric("tokens", "175,000 (whole chat)", { tone: "warning", bar: 0.875 }).metric("window used", "88%", { tone: "warning", bar: 0.875 });
    s.step({
      title: "Every turn sends the whole chat again",
      narrative: "The model remembers nothing between turns, so the app sends the full chat each time. Five turns with a long file each make **175,000 tokens**.",
      insight: "The limit is called the **context window**. Your text, the old turns and the new answer all have to fit in it.",
      code: "window",
      active: ["you", "tok", "model"],
      packet: { edge: "you-tok", label: "the whole chat" },
      traffic: [{ edge: "tok-model", label: "175,000 tokens", tone: "warning", delay: 0.5 }],
    });
    s.prop("you", "text", "file 6 + question").prop("tok", "pieces", "210,000").prop("model", "sees", "too much: refused", "danger").prop("model", "sends", "an error", "danger").prop("you", "answer", "—");
    s.patchInfra("model", { load: 1 });
    s.mem("message", "file 6 and a question", "ref").mem("chat so far", "6 × 35,000 = 210,000", "error");
    s.metric("tokens", "210,000 (whole chat)", { tone: "danger", bar: 1 }).metric("window used", "105%", { tone: "danger", bar: 1 });
    s.step({
      title: "One file too many",
      narrative: "The sixth file brings the chat to **210,000** tokens. This model's window holds 200,000 (for example), so the request is refused.",
      insight: "Count before you send. Most providers have a call that counts tokens for you.",
      code: "window",
      active: ["you", "tok", "model"],
      packet: { edge: "tok-model", label: "210,000 tokens", tone: "danger" },
      traffic: [{ edge: "tok-model", label: "too long", tone: "danger", reverse: true, delay: 0.7 }],
    });
    s.prop("tok", "pieces", "175,000").prop("model", "sees", "files 2 to 6", "success").prop("model", "sends", "an answer", "success").prop("you", "answer", "without file 1", "warning");
    s.patchInfra("model", { load: 0.875 });
    s.mem("chat so far", "turns 2 to 6 = 175,000", "value").mem("file 1", "forgotten", "null");
    s.metric("tokens", "175,000 (whole chat)", { tone: "warning", bar: 0.875 }).metric("window used", "88%", { tone: "warning", bar: 0.875 });
    s.step({
      title: "The app drops the oldest turn",
      narrative: "The app leaves out turn 1 and sends **175,000** tokens. It works, but the model knows nothing about file 1 any more.",
      insight: "A better way is a short summary of the old turns, and sending only the parts of a file that the question needs.",
      code: "window",
      active: ["you", "tok", "model"],
      packet: { edge: "tok-model", label: "turns 2 to 6" },
      traffic: [{ edge: "tok-model", label: "answer", tone: "success", reverse: true, delay: 0.7 }],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("you", 0, 0, { caption: "user", title: "Your message", icon: "user", props: [{ key: "text", value: "900 words" }] });
  s.infra("app", 0, 0, { caption: "app", title: "Word counter", icon: "code", props: [{ key: "guess", value: "—" }] });
  s.infra("model", 0, 0, { caption: "AI model", title: "The model", icon: "brain", props: [{ key: "really gets", value: "—" }] });
  s.infra("bill", 0, 0, { caption: "you pay per token", title: "The bill", icon: "card", props: [{ key: "input", value: "—" }] });
  s.edge("you-app", "you", "app");
  s.edge("app-model", "app", "model", { variant: "chaos" });
  s.edge("model-bill", "model", "bill", { label: "count" });

  s.prop("app", "guess", "900 tokens").mem("plan", "words = tokens", "ref");
  s.step({
    title: "“One word is one token”",
    narrative: "The app counts words to plan its costs. A message of **900 words** should be 900 tokens.",
    insight: "It sounds right, and in a quick test nobody notices.",
    code: "count",
    active: ["you", "app"],
    packet: { edge: "you-app", label: "900 words" },
  });

  s.prop("model", "really gets", "1,200 tokens", "warning").prop("bill", "input", "1,200", "warning");
  s.metric("off by", "+33%", { tone: "warning", bar: 0.33 });
  s.mem("English", "900 words × 4/3 = 1,200", "value");
  s.step({
    title: "The real number is higher",
    narrative: "English needs about 4 tokens for 3 words, so 900 words are about **1,200 tokens**. The bill is a third higher than planned.",
    insight: "You are billed by the tokenizer's count, not by yours.",
    code: "real",
    active: ["app", "model", "bill"],
    packet: { edge: "app-model", label: "1,200 tokens", tone: "warning" },
    traffic: [{ edge: "model-bill", label: "1,200 in", tone: "warning", delay: 0.6 }],
  });

  s.prop("you", "text", "900 words, Hindi").prop("model", "really gets", "3,600 tokens", "danger").prop("bill", "input", "3,600", "danger");
  s.metric("off by", "+300%", { tone: "danger", bar: 1 });
  s.mem("Hindi", "900 words × 4 = 3,600", "error");
  s.step({
    title: "A user writes in Hindi",
    narrative: "Another 900 words, but this time each word needs about 4 tokens (for example). The app still says 900. It's **3,600**.",
    insight: "The gap depends on the language and on the model, so no single factor can fix the guess.",
    code: "language",
    active: ["you", "app", "model", "bill"],
    packet: { edge: "you-app", label: "900 words" },
    traffic: [
      { edge: "app-model", label: "3,600 tokens", tone: "danger", delay: 0.4 },
      { edge: "model-bill", label: "3,600 in", tone: "danger", delay: 0.8 },
    ],
  });

  s.prop("you", "text", "turn 20").prop("app", "guess", "40,000 tokens").prop("model", "really gets", "420,000 in total", "danger").prop("bill", "input", "420,000", "danger");
  s.metric("off by", "+950%", { tone: "danger", bar: 1 });
  s.mem("20 turns", "2,000 × (1 + 2 + … + 20) = 420,000", "error");
  s.step({
    title: "A long chat gets expensive",
    narrative: "Each turn adds 2,000 tokens, so the app plans 20 × 2,000 = 40,000. But every turn sends the **whole chat** again: 2,000 + 4,000 + … + 40,000 = **420,000**.",
    insight: "Twice as many turns cost about four times as much input, unless you shorten or cache the old part.",
    code: "resend",
    active: ["app", "model", "bill"],
    packet: { edge: "app-model", label: "turn 1", tone: "warning" },
    traffic: ["turns 1–2", "turns 1–3", "turns 1–20"].map((label, i) => ({ edge: "app-model", label, tone: i === 2 ? ("danger" as const) : ("warning" as const), delay: 0.3 * (i + 1) })),
  });

  s.prop("you", "text", "160,000 words").prop("app", "guess", "160,000: fits!").prop("model", "really gets", "213,333: refused", "danger");
  s.metric("off by", "+33%", { tone: "warning", bar: 0.33 });
  s.mem("the book", "160,000 × 4/3 = 213,333 of 200,000", "error");
  s.metric("answers", "0", { tone: "danger" });
  s.step({
    title: "“It fits”, and then it doesn't",
    narrative: "A user uploads a book of 160,000 words. The app says it fits into 200,000 tokens. Really it's about **213,000**, so the request is refused.",
    insight: "Money is one half of the problem. The other half is errors that only your longest, most serious users see.",
    code: "refused",
    active: ["app", "model"],
    packet: { edge: "app-model", label: "a whole book", tone: "danger" },
    traffic: [
      { edge: "app-model", label: "too long", tone: "danger", reverse: true, delay: 0.6 },
      { edge: "you-app", label: "error", tone: "danger", reverse: true, delay: 0.95 },
    ],
  });
  return s.steps;
}

export const tokens: PatternDefinition = {
  ...lessonInfo("tokens"),
  intent: "Cut text into pieces from a fixed list and give each piece a number, so a model can work with any text. You pay for these pieces, and only so many fit at once.",
  controls: [
    {
      type: "select",
      key: "text",
      label: "You write",
      options: [
        { value: "common", label: "Everyday words", icon: "message" },
        { value: "rare", label: "A rare word", icon: "search" },
        { value: "hindi", label: "Another language", icon: "globe" },
      ],
    },
    { type: "toggle", key: "letters", label: "Count the letters", icon: "hash" },
    { type: "toggle", key: "long", label: "A very long chat", icon: "layers" },
  ],
  defaultConfig: { text: "common", letters: false, long: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/tokens"),
  anti: { title: "Count words and hope it fits", build: buildAnti },
  guide: {
    useWhen: [
      "**Planning costs:** count the tokens of a typical request, in and out, before you launch.",
      "**Long input:** check that the text and the answer fit in the context window before you send them.",
      "**Several languages:** test with real messages in each one, because the counts differ a lot.",
    ],
    avoidWhen: [
      "Don't guess from words or characters when you need an exact number. Use the counter of the model you call.",
      "Don't fill the window just because you can. It costs more, and models find things less well in a very long text.",
      "Don't make a prompt hard to read to save ten tokens. Drop whole parts that nobody needs instead.",
    ],
    related: [
      { id: "llm", note: "What happens next: the model reads these numbers and predicts the next one." },
      { id: "embeddings", note: "Also turns text into numbers, but those numbers say what the text means." },
      { id: "prompts", note: "How to say what you need clearly, without paying for text that doesn't help." },
    ],
  },
  interview: {
    pitch:
      "A model doesn't read letters. A **tokenizer** cuts the text into pieces from a fixed list and swaps each piece for a number. The list is learned once: start with single bytes and keep gluing the most common pair together, which is called **byte-pair encoding**. So everyday words are one token and rare words are several. Tokens matter to me for two reasons: I **pay** per token, and input plus output must fit in the **context window**.",
    followUps: [
      { level: "beginner", q: "What is a token?", a: "A piece of text with its own number: a whole word, a part of a word, or a single character. In English, 4 tokens are about 3 words." },
      { level: "beginner", q: "Why not simply use whole words?", a: "There are endless words: names, typos, new products, other languages. A list of all of them would be huge and still have gaps. Pieces can build any word, and the list stays at about 50,000 to 250,000 entries." },
      { level: "experienced", q: "Why does output cost more than input?", a: "The model can read all your input tokens at the same time. The answer has to be made one token after the other, and each one needs its own run. Often the price is about five times higher, so asking for a short answer saves real money." },
      { level: "experienced", q: "Why do models get letter counts wrong?", a: "A common word is one number, so the letters inside aren't visible. The model may have learned the spelling, but it doesn't look and count. Spell the word out, or let the model run code." },
      { level: "experienced", q: "Do `cat` and ` cat` give the same token?", a: "Often not. Many tokenizers make the space before a word part of the piece, so the two have different numbers. That's why a stray space at the end of a prompt can change the answer a little." },
      { level: "senior", q: "A chat feature costs three times what you planned. Where do you look?", a: "At the tokens in and out per turn. Usually the history is the reason: every turn sends the whole chat again, so the total grows with the square of the number of turns. I'd summarise old turns, send only the useful parts of documents, limit the answer length, and use the provider's **prompt cache** for the part that stays the same." },
      { level: "senior", q: "You move to a new model. What changes about tokens?", a: "Its tokenizer may be different, so the same text can give a different count, sometimes 30% more. I'd count my real prompts again, then check the cost, the limits in my code and the window. A lower price per token doesn't always mean a lower bill." },
    ],
    tradeoffs: [
      "A bigger piece list gives fewer tokens per text, but the model gets larger, because it needs a row of numbers for every piece.",
      "A long context gives the model more to work with, but every turn costs more and important details are easier to miss.",
      "Dropping old turns is cheap and simple, but it forgets. A summary keeps the main points and costs one more call.",
    ],
    numbers: ["English: 1 token is about 4 characters, and 100 tokens are about 75 words", "Output often costs about 5× as much as input", "Context windows: about 200,000 to 1 million tokens on many current models"],
  },
  refactor: [
    {
      title: "Ask the tokenizer instead of counting words",
      narrative: "The word counter goes. The model's own tokenizer cuts the text, so your number is the number on the bill.",
      insight: "Only the tokenizer of the model you call knows the right count.",
      code: "cut",
      cut: ["app"],
      add: ["tok"],
      wire: ["you-tok", "tok-model"],
    },
    {
      title: "Look at the piece list",
      narrative: "Every piece has a number in the list. Everyday words have their own entry, and rare ones are put together from several.",
      insight: "This explains why two messages of the same length can have very different prices.",
      code: "numbers",
      add: ["list"],
      wire: ["tok-list"],
    },
    {
      title: "Know where the list comes from",
      narrative: "The list was learned from a pile of text by gluing the most common pairs together. Text that looks like that pile is cheap.",
      insight: "Other languages, code and names look less like it, so test with them before you plan a budget.",
      code: "learn",
      add: ["book"],
      wire: ["book-tok"],
    },
    {
      title: "Check the size before you send",
      narrative: "Add up the chat, the files and room for the answer. If it's more than the window, shorten it first.",
      insight: "A clear message to the user is better than an error from the provider.",
      code: "window",
    },
  ],
};
