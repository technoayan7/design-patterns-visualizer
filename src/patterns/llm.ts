import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, StackLayer } from "./types";

const TEMPERATURES = ["low", "normal", "high"] as const;

/** Same numbers as the code listing: counts 7, 2 and 1, dice 0.6. */
const HEAT = {
  low: { value: "0.2", blue: "99.8%", clear: "0.2%", grey: "0%", first: "blue", second: "today", anna: "49%", mia: "2%" },
  normal: { value: "1", blue: "70%", clear: "20%", grey: "10%", first: "blue", second: "today", anna: "40%", mia: "20%" },
  high: { value: "2", blue: "52%", clear: "28%", grey: "20%", first: "clear", second: "tonight", anna: "37%", mia: "26%" },
};

const LAYERS: StackLayer[] = [
  { id: "in", label: "Tokens become numbers", detail: "one long list each" },
  { id: "look", label: "Attention", detail: "look back at other words" },
  { id: "think", label: "Think it over", detail: "each word on its own" },
  { id: "more", label: "The same again and again", detail: "dozens of layers" },
  { id: "out", label: "Score every token", detail: "100,000 or more" },
];

function build(config: PatternConfig): SimStep[] {
  const heat = HEAT[readString(config, "temperature", TEMPERATURES, "normal")];
  const fact = readBool(config, "fact");
  const fresh = readBool(config, "fresh");
  const s = new Scene();

  s.infra("you", 0, 0, { caption: "you", title: "Your message", icon: "user", props: [{ key: "writes", value: "the sky is" }] });
  s.infra("text", 0, 0, { caption: "all the model knows", title: "The text so far", icon: "doc", props: [{ key: "text", value: "—" }, { key: "tokens", value: "0" }] });
  s.stack("layers", 0, 0, { caption: "AI model", title: "Layers", icon: "brain", layers: LAYERS, spread: 1 });
  s.infra("chances", 0, 0, { caption: "what could come next", title: "Chances", icon: "chart", props: [{ key: "blue", value: "—" }, { key: "clear", value: "—" }, { key: "grey", value: "—" }] });
  s.infra("pick", 0, 0, { caption: "roll the dice", title: "Pick one", icon: "target", props: [{ key: "temperature", value: heat.value }, { key: "picked", value: "—" }] });
  s.infra("screen", 0, 0, { caption: "your screen", title: "The answer", icon: "message", props: [{ key: "says", value: "—" }] });
  s.edge("you-text", "you", "text");
  s.edge("text-layers", "text", "layers");
  s.edge("layers-chances", "layers", "chances");
  s.edge("chances-pick", "chances", "pick");
  s.edge("pick-text", "pick", "text", { label: "add it" });
  s.edge("pick-screen", "pick", "screen", { label: "show it" });

  const chances = (rows: Array<[string, string]>, best: string | null) => {
    s.patchInfra("chances", { props: rows.map(([key, value]) => ({ key, value, tone: key === best ? "success" : undefined })) });
  };

  s.mem("training", "done months ago, now frozen", "ref");
  s.step({
    title: "It plays “finish the sentence”",
    narrative: "You write `the sky is`. A large language model, or **LLM**, does one thing: it guesses which token comes next. Then it does that again.",
    insight: "**Training:** it practised this game on a huge pile of text, once. **Answering:** it only uses what it learned, and learns nothing new from you.",
    code: "train",
    active: ["you", "layers"],
    packet: { edge: "you-text", label: "the sky is" },
  });

  s.prop("text", "text", "the · sky · is", "accent").prop("text", "tokens", "3");
  s.patchStack("layers", { focus: "in" });
  s.mem("text so far", "the sky is", "value");
  s.metric("runs of the model", "1");
  s.step({
    title: "Your text goes in as tokens",
    narrative: "The text is cut into **tokens**, here one per word. All of them go into the model together, and each becomes a long list of numbers.",
    insight: "Your text is read in one go, not word by word. Only the answer is made one token at a time.",
    code: "tokens",
    active: ["text", "layers"],
    packet: { edge: "text-layers", label: "the · sky · is" },
  });

  s.patchStack("layers", { focus: "look" });
  s.mem("is", "looks back at sky", "new");
  s.step({
    title: "Attention: words look at each other",
    narrative: "Alone, `is` says very little. So it looks back at the words before it and takes most from `sky`. Now it stands for *the sky is*.",
    insight: "This is **attention**. It's how the model knows what *it* or *she* means. A word can look back, but never at words that come later.",
    code: "look",
    active: ["layers"],
  });

  s.patchStack("layers", { focus: "more" });
  s.mem("is", "sky, colour, weather", "value");
  s.step({
    title: "Many layers, one after another",
    narrative: "Then each word is worked on alone, and the next layer starts with attention again. After dozens of layers, `is` carries what the sentence needs next.",
    insight: "Nobody wrote rules for these layers. Training set billions of numbers inside them, so it's hard to say why a model picked a word.",
    code: "layers",
    active: ["layers"],
  });

  s.patchStack("layers", { focus: "out" });
  chances([["blue", heat.blue], ["clear", heat.clear], ["grey", heat.grey]], "blue");
  s.free("is").mem("best guess", `blue, ${heat.blue}`, "value");
  s.step({
    title: "A chance for every possible token",
    narrative: `The last layer gives a score to **every** token it knows, 100,000 or more. The scores become chances: \`blue\` ${heat.blue}, \`clear\` ${heat.clear}, \`grey\` ${heat.grey}.`,
    insight: "The model doesn't answer with a word. It answers with a list of chances, and all of them together make 100%.",
    code: "chances",
    active: ["layers", "chances"],
    packet: { edge: "layers-chances", label: `blue ${heat.blue}`, tone: "success" },
    traffic: [
      { edge: "layers-chances", label: `clear ${heat.clear}`, tone: "neutral", delay: 0.25 },
      { edge: "layers-chances", label: `grey ${heat.grey}`, tone: "neutral", delay: 0.5 },
    ],
  });

  s.prop("pick", "picked", heat.first, "success");
  s.mem("dice", "0.6", "value");
  const why = {
    "0.2": "Temperature **0.2** makes the favourite even stronger, so the dice hardly matters: it picks `blue`, again and again.",
    "1": "The app rolls a dice: **0.6**. `blue` covers everything up to 0.70, so `blue` is picked. In another chat it could be `clear`.",
    "2": "Temperature **2** makes the chances more equal. The dice shows **0.6**, but `blue` only covers up to 0.52, so `clear` is picked.",
  }[heat.value];
  s.step({
    title: "Pick one token",
    narrative: why ?? "",
    insight: "**Temperature** decides how much luck is allowed: low for steady answers, high for surprising ones. Some newer services no longer let you change it.",
    code: heat.value === "1" ? "pick" : "temperature",
    active: ["chances", "pick"],
    packet: { edge: "chances-pick", label: "roll: 0.6" },
  });

  s.prop("text", "text", `the · sky · is · ${heat.first}`, "accent").prop("text", "tokens", "4").prop("screen", "says", heat.first, "success");
  s.patchStack("layers", { focus: undefined });
  s.free("dice").free("best guess").mem("text so far", `the sky is ${heat.first}`, "value");
  s.step({
    title: "Add it to the text and show it",
    narrative: `\`${heat.first}\` is added to the end of the text. You see it at once, while the model is still working on the rest.`,
    insight: "This is why answers appear word by word. It's not a trick: the next word doesn't exist yet.",
    code: "add",
    active: ["pick", "text", "screen"],
    packet: { edge: "pick-text", label: heat.first, tone: "success" },
    traffic: [{ edge: "pick-screen", label: heat.first, tone: "success", delay: 0.2 }],
  });

  chances([[heat.second, "100%"]], heat.second);
  s.prop("pick", "picked", heat.second, "success").prop("text", "text", `… is · ${heat.first} · ${heat.second}`, "accent").prop("text", "tokens", "5").prop("screen", "says", `${heat.first} ${heat.second}`, "success");
  s.mem("text so far", `the sky is ${heat.first} ${heat.second}`, "value");
  s.metric("runs of the model", "2");
  s.step({
    title: "Go again, with one more word",
    narrative: `The longer text goes through all layers again. After \`${heat.first}\` our small model has only ever seen \`${heat.second}\`, so its chance is 100%.`,
    insight: "One full run per token makes long answers slow and expensive. Real systems keep the work on the earlier tokens, so only the new one is computed.",
    code: "repeat",
    active: ["text", "layers", "chances", "pick", "screen"],
    packet: { edge: "text-layers", label: `… ${heat.first}` },
    traffic: [
      { edge: "layers-chances", label: `${heat.second} 100%`, tone: "success", delay: 0.35 },
      { edge: "chances-pick", label: heat.second, tone: "success", delay: 0.6 },
      { edge: "pick-text", label: heat.second, tone: "success", delay: 0.9 },
      { edge: "pick-screen", label: heat.second, tone: "success", delay: 0.95 },
    ],
  });

  chances([["(the end)", "100%"]], "(the end)");
  s.prop("pick", "picked", "(the end)", "success");
  s.metric("runs of the model", "3");
  s.step({
    title: "It decides when to stop",
    narrative: `One special token means *the end*. When it's picked, the loop stops. **Three** runs gave you: *the sky is ${heat.first} ${heat.second}*.`,
    insight: "Your app can also set a maximum length. If the answer hits it, it's cut off in the middle of a sentence.",
    code: "stop",
    active: ["pick", "chances"],
    packet: { edge: "chances-pick", label: "the end", tone: "success" },
  });

  if (fact) {
    chances([["Anna", heat.anna], ["Tom", heat.anna], ["Mia", heat.mia]], null);
    s.prop("you", "writes", "who won in 1987?").prop("screen", "says", "Tom won it.", "danger").prop("text", "text", "who won in 1987?", "accent").prop("text", "tokens", "5").prop("pick", "picked", "Tom", "danger");
    s.metric("runs of the model", "one per token");
    s.mem("text so far", "who won in 1987?", "value").mem("knows the winner", "no", "error");
    s.step({
      title: "Ask for something it doesn't know",
      narrative: "Who won the village cup in 1987? The model never read about it. But names fit well after *won by*, so it picks one: **Tom**. It sounds completely sure.",
      insight: "This is a **hallucination**. The model writes what is *likely*. It doesn't look anything up, so a wrong answer reads just like a right one.",
      code: "guess",
      active: ["you", "text", "layers", "chances", "pick", "screen"],
      packet: { edge: "you-text", label: "who won in 1987?" },
      traffic: [
        { edge: "text-layers", label: "1987?", delay: 0.25 },
        { edge: "layers-chances", label: "Anna, Tom, Mia?", tone: "warning", delay: 0.5 },
        { edge: "chances-pick", label: "Tom", tone: "danger", delay: 0.7 },
        { edge: "pick-screen", label: "Tom won it.", tone: "danger", delay: 0.95 },
      ],
    });
    chances([["Mia", "97%"], ["Anna", "2%"], ["Tom", "1%"]], "Mia");
    s.prop("screen", "says", "Mia won it.", "success").prop("text", "text", "club page + question", "accent").prop("text", "tokens", "300").prop("pick", "picked", "Mia", "success");
    s.mem("text so far", "the club's page, then the question", "value").mem("knows the winner", "yes, it's on the page", "new");
    s.step({
      title: "Put the facts into the text",
      narrative: "Now the app adds the club's history page to the question. The page says *1987: Mia*, so attention finds it, and `Mia` gets **97%**.",
      insight: "Give it the source and allow it to say “I don't know”. Mistakes become rare, but check the answers that matter.",
      code: "tokens",
      active: ["text", "layers", "chances", "pick", "screen"],
      packet: { edge: "you-text", label: "page + question" },
      traffic: [
        { edge: "text-layers", label: "1987: Mia", tone: "success", delay: 0.4 },
        { edge: "layers-chances", label: "Mia 97%", tone: "success", delay: 0.65 },
        { edge: "chances-pick", label: "Mia", tone: "success", delay: 0.8 },
        { edge: "pick-screen", label: "Mia won it.", tone: "success", delay: 0.95 },
      ],
    });
  }

  if (fresh) {
    chances([["Sam", "98%"], ["others", "2%"]], "Sam");
    s.metric("runs of the model", "one per token");
    s.prop("you", "writes", "what's my name?").prop("screen", "says", "You're Sam.", "success").prop("text", "text", "old messages + new question", "accent").prop("text", "tokens", "40").prop("pick", "picked", "Sam", "success");
    s.free("knows the winner").mem("text so far", "I'm Sam … what's my name?", "value");
    s.step({
      title: "It seems to remember you",
      narrative: "You wrote *I'm Sam* earlier. Now you ask for your name, and it knows. The app simply sent the **whole chat** again, with your question at the end.",
      insight: "The model keeps nothing between two calls. The text it gets is its only memory, and it must fit in the **context window**.",
      code: "memory",
      active: ["you", "text", "layers", "pick", "screen"],
      packet: { edge: "you-text", label: "the whole chat" },
      traffic: [
        { edge: "text-layers", label: "I'm Sam …", delay: 0.4 },
        { edge: "pick-screen", label: "You're Sam.", tone: "success", delay: 0.95 },
      ],
    });
    chances([["I", "90%"], ["Your", "10%"]], "I");
    s.prop("screen", "says", "I don't know it.", "warning").prop("text", "text", "what's my name?", "accent").prop("text", "tokens", "5").prop("pick", "picked", "I", "warning");
    s.mem("text so far", "what's my name?", "value").mem("Sam", "not in this text", "null");
    s.step({
      title: "A new chat starts empty",
      narrative: "You open a new chat and ask again. *I'm Sam* isn't in this text, so the model has no way to know.",
      insight: "Apps that remember you save notes and add them to the text of every new chat. The model itself hasn't changed.",
      code: "memory",
      active: ["you", "text", "layers", "pick", "screen"],
      packet: { edge: "you-text", label: "what's my name?" },
      traffic: [{ edge: "pick-screen", label: "I don't know it.", tone: "warning", delay: 0.9 }],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("you", 0, 0, { caption: "you", title: "Chat", icon: "user", props: [{ key: "answer", value: "—" }] });
  s.infra("bot", 0, 0, { caption: "looks for your question", title: "Answer bot", icon: "bot", props: [{ key: "asked", value: "—" }] });
  s.infra("table", 0, 0, { caption: "written by hand", title: "Ready answers", icon: "database", props: [{ key: "rows", value: "3" }] });
  s.edge("you-bot", "you", "bot");
  s.edge("bot-table", "bot", "table", { variant: "chaos", label: "same question?" });

  s.mem("row 1", "how is the sky? → The sky is blue today.", "ref");
  s.metric("rows", "3");
  s.step({
    title: "Write every answer yourself",
    narrative: "Before LLMs, a chatbot was often a table: a question on the left, a ready answer on the right. This one has **3** rows.",
    insight: "Every answer is checked by a person, so the bot never makes anything up. That's its strong side.",
    code: "table",
    active: ["bot", "table"],
  });

  s.prop("bot", "asked", "how is the sky?").prop("you", "answer", "It's blue today.", "success");
  s.metric("questions answered", "100%", { tone: "success", bar: 1 });
  s.step({
    title: "The exact question works",
    narrative: "You ask `how is the sky?`. The row exists, so the answer comes at once.",
    insight: "It only copies. It has no idea what a sky is.",
    code: "match",
    active: ["you", "bot", "table"],
    packet: { edge: "you-bot", label: "how is the sky?" },
    traffic: [{ edge: "bot-table", label: "row 1", tone: "success", reverse: true, delay: 0.5 }, { edge: "you-bot", label: "it's blue", tone: "success", reverse: true, delay: 0.9 }],
  });

  s.prop("bot", "asked", "in other words", "warning").prop("you", "answer", "I don't understand", "danger");
  s.metric("questions answered", "50%", { tone: "danger", bar: 0.5 });
  s.mem("what does the sky look like?", "no row", "error");
  s.step({
    title: "Other words, no answer",
    narrative: "Someone asks `what does the sky look like?`. It's the same question, but no row has these words: **I don't understand**.",
    insight: "There are endless ways to ask one thing, and each needs its own row.",
    code: "miss",
    active: ["you", "bot", "table"],
    packet: { edge: "you-bot", label: "…look like?" },
    traffic: [{ edge: "bot-table", label: "no row", tone: "danger", reverse: true, delay: 0.5 }, { edge: "you-bot", label: "no answer", tone: "danger", reverse: true, delay: 0.9 }],
  });

  s.prop("table", "rows", "5,003", "warning");
  s.metric("rows", "5,003", { tone: "warning" }).metric("questions answered", "60%", { tone: "warning", bar: 0.6 });
  s.step({
    title: "So you add more rows",
    narrative: "The team writes **5,000** more rows. The bot now answers 6 of 10 questions, and every change of the opening hours means editing dozens of rows.",
    insight: "The work grows with every question, but the gaps never close.",
    code: "grow",
    active: ["table"],
    packet: { edge: "bot-table", label: "+5,000 rows", tone: "warning" },
  });

  s.prop("bot", "asked", "two things at once", "danger").prop("you", "answer", "I don't understand.", "danger");
  s.mem("two questions in one", "no row", "error");
  s.metric("questions answered", "60%", { tone: "danger", bar: 0.6 });
  s.step({
    title: "A real sentence breaks it",
    narrative: "`Is it nice outside, and are you open?` Two questions in one. There's no row for that, and there never will be. The customer calls the hotline.",
    insight: "Ready answers can't be combined. An LLM builds a new sentence one token at a time, so it can answer things nobody wrote down.",
    code: "end",
    active: ["you", "bot"],
    packet: { edge: "you-bot", label: "two questions" },
    traffic: [{ edge: "you-bot", label: "no answer", tone: "danger", reverse: true, delay: 0.7 }],
  });
  return s.steps;
}

export const llm: PatternDefinition = {
  ...lessonInfo("llm"),
  intent: "Write an answer one token at a time: read all the text so far, work out a chance for every possible next token, pick one, add it, and go again.",
  controls: [
    {
      type: "select",
      key: "temperature",
      label: "Temperature",
      options: [
        { value: "low", label: "Low", icon: "target" },
        { value: "normal", label: "Normal", icon: "temperature" },
        { value: "high", label: "High", icon: "flame" },
      ],
    },
    { type: "toggle", key: "fact", label: "Ask what it can't know", icon: "bug" },
    { type: "toggle", key: "fresh", label: "Start a new chat", icon: "message" },
  ],
  defaultConfig: { temperature: "normal", fact: false, fresh: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/llm"),
  anti: { title: "A table of ready answers", build: buildAnti },
  guide: {
    useWhen: [
      "**Language is the job:** summaries, drafts, translations, sorting messages, answering in the user's own words.",
      "The input comes in endless forms, so you can't write a rule for each one.",
      "A person or a check looks at the result, or a small mistake does little harm.",
    ],
    avoidWhen: [
      "The answer must be exact and the same every time: sums, prices, tax, who may log in. Use ordinary code.",
      "You need a fact that isn't in the text you send. Look it up first, then let the model write the answer.",
      "A simple rule already works. It's cheaper, faster and easier to test.",
    ],
    related: [
      { id: "tokens", note: "The pieces that go in and come out, one by one, and what they cost." },
      { id: "prompts", note: "The text is all the model knows, so this is how to write it well." },
      { id: "fineTuning", note: "Continue the training with your own examples, and when that is worth it." },
    ],
  },
  interview: {
    pitch:
      "An LLM plays *finish the sentence*. My text goes in as **tokens**. In every layer the tokens look back at each other, which is called **attention**. At the end the model gives a **chance for every possible next token**. One is picked, added to the text, and the whole thing runs again until an end token comes. So the answer streams word by word, and the model writes what is *likely*. It doesn't look up what is *true*.",
    followUps: [
      { level: "beginner", q: "What is the difference between training and answering?", a: "Training happens once: the model reads a huge amount of text and adjusts billions of numbers until it guesses the next token well. Answering uses those numbers without changing them. So it doesn't learn from your chat, and it knows nothing that happened after the training." },
      { level: "beginner", q: "What does temperature do?", a: "It decides how much luck is allowed when a token is picked. Low makes the most likely token win almost always. High gives the others a better chance. It doesn't make the model smarter, and some newer services no longer let you set it." },
      { level: "experienced", q: "Why does it make things up?", a: "It learned to continue text in a likely way, and a likely sentence can be false. Training and tests also reward a good guess more than *I don't know*. I give it the source text, allow it to say that it doesn't know, ask it where the answer comes from, and check what matters." },
      { level: "experienced", q: "Is the answer always the same at temperature 0?", a: "Usually, but not always. The top token wins each time, yet the servers work on many requests together, and tiny rounding differences can change a close decision. From then on the text is different. So don't build tests that need the exact same words." },
      { level: "experienced", q: "What is attention, in simple words?", a: "For every token, the model works out which earlier tokens matter to it, and mixes in information from them. In *the cat was tired, so it slept*, the word *it* takes a lot from *cat*. A model that writes text can only look back, never ahead." },
      { level: "senior", q: "The first word takes 3 seconds, and then the text flows. Why, and what do you do?", a: "Before the first token, the model must read the whole input. That time grows with its length. After that, each token needs only a small step. I'd shorten the input, use the provider's **prompt cache** for the part that never changes, and choose a smaller model for simple questions. Streaming helps too, as people see the first words sooner." },
      { level: "senior", q: "When would you not use an LLM?", a: "When a wrong answer is expensive and nothing can check it, when the rule is simple, or when the answer must come in a few milliseconds. A good mix is common: the LLM understands the request, and ordinary code looks up the price and does the sum." },
    ],
    tradeoffs: [
      "Bigger models give better answers, but each token takes longer and costs more. Use the smallest one that passes your tests.",
      "A higher temperature gives more variety, and also more mistakes.",
      "More text in the window gives the model more facts, but it's slower and dearer, and details in the middle are easier to miss.",
    ],
    numbers: ["One run of the model per token of the answer", "Typical models choose from 50,000 to 250,000 tokens each time", "People read about 5 tokens per second, so 20 or more feels fast"],
  },
  refactor: [
    {
      title: "Throw away the table",
      narrative: "The table of questions goes. The text itself becomes the input, whatever words the user chooses.",
      insight: "You no longer have to foresee every question.",
      code: "tokens",
      cut: ["bot", "table"],
      add: ["text"],
      wire: ["you-text"],
    },
    {
      title: "Add a trained model",
      narrative: "The model's layers learned from a huge pile of text how sentences go on.",
      insight: "Instead of copying an answer, it understands the words by looking at them together.",
      code: "layers",
      add: ["layers"],
      wire: ["text-layers"],
    },
    {
      title: "Turn the result into one word",
      narrative: "The model gives a chance to every possible token, and one of them is picked.",
      insight: "Here you decide between steady and surprising answers.",
      code: "pick",
      add: ["chances", "pick", "screen"],
      wire: ["layers-chances", "chances-pick", "pick-screen"],
    },
    {
      title: "Close the loop",
      narrative: "The picked token is added to the text, and the model runs again until it picks *the end*.",
      insight: "This small loop is the whole answer machine. It's also why it can write a sentence that nobody has written before.",
      code: "repeat",
      wire: ["pick-text"],
    },
  ],
};
