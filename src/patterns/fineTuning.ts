import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

const NEEDS = ["style", "facts", "simple"] as const;

function build(config: PatternConfig): SimStep[] {
  const need = readString(config, "need", NEEDS, "style");
  const messy = readBool(config, "messy");
  const small = readBool(config, "small");
  const s = new Scene();
  const score = (n: number) => {
    const tone: Tone = n >= 18 ? "success" : n >= 14 ? "warning" : "danger";
    s.metric("good answers", `${n} of 20`, { tone, bar: n / 20 });
    s.prop("tests", "passed", `${n} of 20`, tone);
  };
  const spent = (time: string, money: string) => s.metric("time spent", time).metric("money spent", money);

  s.infra("customer", 0, 0, { caption: "shop customer", title: "Customer", icon: "user", props: [{ key: "reads", value: "—" }] });
  s.infra("tests", 0, 0, { caption: "always the same 20", title: "Test questions", icon: "flask", props: [{ key: "passed", value: "—" }] });
  s.infra("note", 0, 0, { caption: "1. tell it", title: "Note (prompt)", icon: "doc", props: [{ key: "says", value: "—" }] });
  s.infra("bot", 0, 0, { caption: "the shop's helper", title: "Support bot", icon: "bot", props: [{ key: "answers", value: "—" }] });
  s.infra("course", 0, 0, { caption: "3. train it", title: "Course (fine-tuning)", icon: "factory", props: [{ key: "examples", value: "—" }] });
  s.infra("shelf", 0, 0, { caption: "2. hand it a book", title: "Policy pages (RAG)", icon: "book", props: [{ key: "returns", value: "—" }] });
  s.infra("model", 0, 0, { caption: "AI model", title: "The model", icon: "brain", props: [{ key: "add-on", value: "none" }] });
  s.edge("customer-bot", "customer", "bot");
  s.edge("tests-bot", "tests", "bot");
  s.edge("note-bot", "note", "bot", { label: "with every call" });
  s.edge("bot-shelf", "bot", "shelf", { label: "look it up" });
  s.edge("bot-model", "bot", "model");
  s.edge("course-model", "course", "model", { label: "train" });

  s.mem("the need", { style: "sound like our shop", facts: "know the new rules", simple: "answer in one sentence" }[need], "ref");
  s.step({
    title: "Three ways to teach a new helper",
    narrative: "Your shop has a support bot. To make it better you can **tell** it what to do (a prompt), **hand it a book** (RAG), or **send it on a course** (fine-tuning).",
    insight: "It's like a new colleague: a note takes minutes, a folder on the desk takes days, a course takes weeks. Start with the note.",
    code: "ways",
    active: ["note", "shelf", "course"],
  });

  const bad = { style: "Dear customer, …", facts: "30 days (old rule)", simple: "a long letter" }[need];
  s.prop("bot", "answers", bad, "warning").prop("customer", "reads", bad, "warning");
  score(0);
  spent("1 hour", "$0");
  s.step({
    title: "Measure before you change anything",
    narrative: {
      style: "Collect 20 real questions and say what a good answer looks like: it opens with *Hi there!*, as your shop always does. Today **0 of 20** do.",
      facts: "Since yesterday, returns must arrive within **14 days**. You ask 20 questions about the new rules. The bot still says 30 days: **0 of 20**.",
      simple: "You want answers in one sentence. You collect 20 real questions and check. The bot writes long letters: **0 of 20**.",
    }[need],
    insight: "Without a fixed test, you'd judge by two or three answers that happen to look nice.",
    code: "measure",
    active: ["tests", "bot", "model"],
    packet: { edge: "tests-bot", label: "20 questions" },
    traffic: [
      { edge: "bot-model", label: "20 questions", delay: 0.35 },
      { edge: "tests-bot", label: "0 good", tone: "danger", reverse: true, delay: 0.95 },
    ],
  });

  if (need === "simple" && messy) {
    s.prop("note", "says", "one sentence + explain all", "danger").prop("bot", "answers", "sometimes short", "warning").prop("customer", "reads", "sometimes a letter", "warning");
    score(10);
    spent("2 hours", "$0");
    s.mem("the note", "contradicts itself", "error");
    s.step({
      title: "The note says two things at once",
      narrative: "Someone wrote *answer in one sentence*, and someone else added *always explain everything*. The bot follows one or the other: **10 of 20**.",
      insight: "A model can't ask you which rule you meant. Unclear input gives unclear answers, whichever way you choose.",
      code: "messy",
      active: ["note", "bot", "tests"],
      packet: { edge: "note-bot", label: "two rules", tone: "danger" },
      traffic: [{ edge: "tests-bot", label: "10 good", tone: "danger", reverse: true, delay: 0.8 }],
    });
    s.free("the note");
  }

  const noteScore = { style: 14, facts: 0, simple: 19 }[need];
  s.prop("note", "says", { style: "Open with Hi there!", facts: "If unsure, say so", simple: "Use one sentence" }[need], "accent");
  s.prop("bot", "answers", { style: "Hi there! (mostly)", facts: "I don't know", simple: "one sentence" }[need], need === "simple" ? "success" : "warning");
  s.prop("customer", "reads", { style: "Hi there! (mostly)", facts: "I don't know", simple: "one sentence" }[need], need === "simple" ? "success" : "warning");
  score(noteScore);
  spent("2 hours", "$0");
  s.step({
    title: "First, write a better note",
    narrative: {
      style: "You describe the style in the prompt and add two examples. It takes 2 hours and costs nothing. Now **14 of 20** are good.",
      facts: "The note now says *if you aren't sure, say so*. The bot stops guessing and says *I don't know*. That's honest, but still **0 of 20** are helpful.",
      simple: "You add one line to the prompt: *answer in one sentence*. It takes 2 hours with testing and costs nothing. **19 of 20** are good.",
    }[need],
    insight: "The note is sent with every single call. You can change it in a minute and take it back in a minute.",
    code: need === "simple" ? "note" : need === "style" ? "habit" : "knowledge",
    active: ["note", "bot", "tests"],
    packet: { edge: "note-bot", label: "new note" },
    traffic: [
      { edge: "bot-model", label: "note + question", delay: 0.4 },
      { edge: "tests-bot", label: `${noteScore} good`, tone: noteScore === 19 ? "success" : "warning", reverse: true, delay: 0.95 },
    ],
  });

  if (need === "simple") {
    s.mem("decision", "stop here", "new");
    s.step({
      title: "Good enough? Then stop",
      narrative: "The bot can already write one sentence. It only needed to be **told**. No pages, no course.",
      insight: "Many teams start training a model for a problem that one clear line would have solved.",
      code: "enough",
      active: ["note", "bot"],
      packet: { edge: "customer-bot", label: "one sentence", tone: "success", reverse: true },
    });
    s.prop("note", "version", "v2, tested", "success");
    s.step({
      title: "Keep the note like code",
      narrative: "Save the note as **version 2** together with its test result. Whoever changes a word runs the 20 questions again.",
      insight: "A small change can help one question and break three others. The test shows it before your customers do.",
      code: "measure",
      active: ["note", "tests", "bot"],
      packet: { edge: "tests-bot", label: "20 questions" },
      traffic: [{ edge: "tests-bot", label: "19 good", tone: "success", reverse: true, delay: 0.7 }],
    });
  }

  if (need === "facts") {
    s.mem("what's missing", "knowledge", "new");
    s.step({
      title: "What is missing? Knowledge",
      narrative: "The bot can't know a rule from yesterday, however nicely you ask. And your shop has **300 pages** of rules, too much for a note.",
      insight: "Ask yourself: would a smart new colleague fail here because they don't *know* something? Then hand them the book.",
      code: "knowledge",
      active: ["bot", "shelf"],
    });
    if (messy) {
      s.prop("shelf", "returns", "14 days, and 30 days", "danger").prop("bot", "answers", "14 or 30 days", "danger").prop("customer", "reads", "14 or 30 days", "danger");
      score(10);
      spent("3 days", "$20");
      s.mem("on the shelf", "the new page and the old one", "error");
      s.step({
        title: "An old page is still on the shelf",
        narrative: "The bot looks up the pages, but someone left last year's version there. Half of the time it finds the wrong one: **10 of 20**.",
        insight: "The bot repeats what the page says. If your pages contradict each other, so does your bot.",
        code: "messy",
        active: ["bot", "shelf", "tests"],
        packet: { edge: "bot-shelf", label: "returns?" },
        traffic: [
          { edge: "bot-shelf", label: "30 days (old)", tone: "danger", reverse: true, delay: 0.5 },
          { edge: "tests-bot", label: "10 good", tone: "danger", reverse: true, delay: 0.95 },
        ],
      });
      s.free("on the shelf");
    }
    s.prop("shelf", "returns", "14 days", "success").prop("shelf", "pages", "300");
    spent("3 days", "$20");
    s.step({
      title: messy ? "Remove the old page" : "Put your pages where the bot can search",
      narrative: messy
        ? "You delete the old version and give every page an owner and a date. The search now finds exactly one answer."
        : "You load all 300 pages into a search. That takes 3 days and about $20 (for example). The model itself stays as it is.",
      insight: "This is **RAG**: search first, then let the model write the answer from what was found.",
      code: "shelf",
      active: ["shelf"],
    });
    s.prop("bot", "answers", "14 days", "success").prop("customer", "reads", "14 days + the page", "success");
    score(19);
    s.step({
      title: "Look it up, then answer",
      narrative: "For each question the bot finds the right page and sends it along with the question. The model reads *14 days* and answers: **19 of 20**.",
      insight: "The answer can show its source, so the customer can check it. A trained model can't do that.",
      code: "lookup",
      active: ["bot", "shelf", "model", "tests"],
      packet: { edge: "bot-shelf", label: "returns?" },
      traffic: [
        { edge: "bot-shelf", label: "14 days", tone: "success", reverse: true, delay: 0.35 },
        { edge: "bot-model", label: "page + question", delay: 0.7 },
        { edge: "tests-bot", label: "19 good", tone: "success", reverse: true, delay: 1 },
      ],
    });
    s.prop("shelf", "returns", "21 days", "success").prop("bot", "answers", "21 days", "success").prop("customer", "reads", "21 days + the page", "success");
    s.step({
      title: "The rule changes again",
      narrative: "Next week it's 21 days. Someone edits **one page**, and the very next answer is right.",
      insight: "Facts live in a place where you can change them. The model only has to read.",
      code: "edit",
      active: ["shelf", "bot", "customer"],
      packet: { edge: "bot-shelf", label: "21 days", tone: "success", reverse: true },
      traffic: [{ edge: "customer-bot", label: "21 days", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  if (need === "style") {
    s.mem("what's missing", "a habit", "new");
    s.step({
      title: "What is missing? A habit",
      narrative: "The bot knows the style by now, but in 6 of 20 answers it **slips back** to *Dear customer*. A longer note helps less and less.",
      insight: "Ask yourself: does it fail although it was told? Then it doesn't need more facts, it needs **practice**.",
      code: "habit",
      active: ["note", "bot"],
      packet: { edge: "customer-bot", label: "Dear customer, …", tone: "warning", reverse: true },
    });
    const badData = () => {
      s.prop("course", "examples", "300, half wrong", "danger");
      spent("2 weeks", "$200");
      s.mem("examples", "150 Hi there!, 150 Dear customer", "error");
      s.step({
        title: "300 examples, taken from old emails",
        narrative: "To save time, nobody reads them. **Half** of the old emails open with *Dear customer*.",
        insight: "Training copies whatever you show, also the parts you didn't mean.",
        code: "messy",
        active: ["course"],
        packet: { edge: "course-model", label: "300 examples", tone: "danger" },
      });
      s.prop("model", "add-on", "style v1", "danger").prop("bot", "answers", "Hi or Dear", "danger").prop("customer", "reads", "Hi or Dear", "danger");
      score(10);
      s.step({
        title: "Worse than before",
        narrative: "The same 20 questions show it: only **10 of 20**. The note alone had 14. Two weeks and $200 are gone.",
        insight: "Because you measured before, you see it today and not in the customer reviews.",
        code: "retest",
        active: ["tests", "bot", "model"],
        packet: { edge: "tests-bot", label: "20 questions" },
        traffic: [{ edge: "tests-bot", label: "10 good", tone: "danger", reverse: true, delay: 0.7 }],
      });
      s.free("examples");
    };
    if (messy) badData();
    s.prop("course", "examples", "300, all checked", "success");
    spent(messy ? "3 weeks" : "2 weeks", messy ? "$200" : "$0");
    s.step({
      title: messy ? "Clean up the examples" : "Collect good examples",
      narrative: `You collect **300** real questions with the answer you'd want, and people check each one. ${messy ? "This is the work that was skipped" : "This takes most of the 2 weeks"}. The 20 test questions stay out.`,
      insight: "300 clean examples beat 3,000 careless ones. If a test question is also an example, the test only shows a good memory.",
      code: "collect",
      active: ["course", "tests"],
    });
    s.prop("model", "add-on", "style v1", "success");
    spent(messy ? "3 weeks" : "2 weeks", messy ? "$400" : "$200");
    s.mem("the big model", "frozen, unchanged", "ref").mem("add-on", "small, holds only the style", "new");
    s.step({
      title: "Train a small add-on, not the whole brain",
      narrative: "The model practises on the examples. With **LoRA**, the big model stays frozen and only a small add-on learns, like sticky notes in a textbook.",
      insight: "The add-on is often less than 1% of the model's size. So it's cheap to train, and you can take it off again.",
      code: "train",
      active: ["course", "model"],
      packet: { edge: "course-model", label: "300 examples", tone: "success" },
    });
    s.prop("bot", "answers", "Hi there!", "success").prop("customer", "reads", "Hi there!", "success");
    score(19);
    s.step({
      title: "Ask the same 20 questions again",
      narrative: "Before: 14. After: **19 of 20**. You also test what the bot could do before, such as sums and other languages, because training can damage other skills.",
      insight: "Only the same test before and after tells you if the money was worth it.",
      code: "retest",
      active: ["tests", "bot", "model"],
      packet: { edge: "tests-bot", label: "20 questions" },
      traffic: [
        { edge: "bot-model", label: "20 questions", delay: 0.35 },
        { edge: "tests-bot", label: "19 good", tone: "success", reverse: true, delay: 0.95 },
      ],
    });
    s.prop("note", "says", "3 short lines", "success");
    s.metric("prompt", "900 → 100 tokens", { tone: "success" });
    s.step({
      title: "Go live, and keep a way back",
      narrative: "The long style rules can leave the note: **900** tokens become 100, on every call. The old version stays ready, in case something goes wrong.",
      insight: "A trained model is something you now own. When a better base model comes out, you train and test again.",
      code: "ship",
      active: ["customer", "bot", "note", "model"],
      packet: { edge: "note-bot", label: "100 tokens", tone: "success" },
      traffic: [{ edge: "customer-bot", label: "Hi there! …", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  if (small) {
    s.patchInfra("model", { caption: "a much smaller model" });
    s.prop("course", "examples", "1,000 checked answers", "accent").prop("model", "add-on", "this one job", "accent");
    score(18);
    s.metric("1 million answers", "$3,000 → $300", { tone: "success", bar: 0.1 });
    s.mem("big model", "500 in + 200 out: $3,000 per million answers", "value").mem("small model", "same tokens, 1/10 of the price: $300", "new");
    s.step({
      title: "A small model for one narrow job",
      narrative: "A million answers a month cost **$3,000** (for example). You train a small model on 1,000 checked answers. It reaches **18 of 20**, for **$300**.",
      insight: "This is the other good reason to fine-tune: the same quality for one job, cheaper and faster. If the examples come from another company's model, check that its terms allow it.",
      code: "small",
      active: ["course", "model", "tests", "bot"],
      packet: { edge: "course-model", label: "1,000 answers", tone: "success" },
      traffic: [{ edge: "tests-bot", label: "18 good", tone: "success", reverse: true, delay: 0.8 }],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("customer", 0, 0, { caption: "shop customer", title: "Customer", icon: "user", props: [{ key: "reads", value: "—" }] });
  s.infra("rules", 0, 0, { caption: "changes often", title: "The shop's rules", icon: "doc", props: [{ key: "returns", value: "30 days" }] });
  s.infra("bot", 0, 0, { caption: "the shop's helper", title: "Support bot", icon: "bot", props: [{ key: "answers", value: "—" }] });
  s.infra("course", 0, 0, { caption: "for every change", title: "Course (fine-tuning)", icon: "factory", props: [{ key: "runs", value: "0" }] });
  s.infra("model", 0, 0, { caption: "AI model", title: "The model", icon: "brain", props: [{ key: "learned", value: "—" }] });
  s.edge("customer-bot", "customer", "bot");
  s.edge("bot-model", "bot", "model");
  s.edge("rules-course", "rules", "course", { variant: "chaos" });
  s.edge("course-model", "course", "model", { variant: "chaos", label: "train" });

  s.prop("course", "runs", "1").prop("model", "learned", "30 days");
  s.metric("money spent", "$200").metric("wrong answers", "0", { tone: "success" });
  s.mem("idea", "train the rules into the model", "ref");
  s.step({
    title: "“Let's train it on our rules”",
    narrative: "The team turns all shop rules into training examples and fine-tunes the model. A few days and **$200** later, it knows: returns within 30 days.",
    insight: "It sounds logical: we want it to know our rules, so we teach it.",
    code: "bake",
    active: ["rules", "course", "model"],
    packet: { edge: "rules-course", label: "all rules" },
    traffic: [{ edge: "course-model", label: "training", delay: 0.6 }],
  });

  s.prop("bot", "answers", "30 days", "success").prop("customer", "reads", "30 days", "success");
  s.step({
    title: "Monday: it works",
    narrative: "Customers ask, and the bot answers *30 days*. Everybody is happy.",
    insight: "Nobody asks how it could name its source. It can't: the rule is somewhere in billions of numbers.",
    code: "answer",
    active: ["customer", "bot", "model"],
    packet: { edge: "customer-bot", label: "returns?" },
    traffic: [{ edge: "bot-model", label: "30 days", tone: "success", reverse: true, delay: 0.5 }, { edge: "customer-bot", label: "30 days", tone: "success", reverse: true, delay: 0.9 }],
  });

  s.prop("rules", "returns", "14 days", "accent").prop("bot", "answers", "30 days (wrong)", "danger").prop("customer", "reads", "30 days (wrong)", "danger");
  s.metric("wrong answers", "every one", { tone: "danger", bar: 1 });
  s.mem("real rule", "14 days", "value").mem("the model says", "30 days, completely sure", "error");
  s.step({
    title: "Tuesday: the rule changes",
    narrative: "The shop now gives only **14 days**. The model was trained last week, so it still says 30, just as sure as before.",
    insight: "Training is a photo of one day. The model has no idea that the world moved on.",
    code: "change",
    active: ["rules", "bot", "customer", "model"],
    packet: { edge: "customer-bot", label: "returns?" },
    traffic: [{ edge: "bot-model", label: "30 days", tone: "danger", reverse: true, delay: 0.5 }, { edge: "customer-bot", label: "30 days", tone: "danger", reverse: true, delay: 0.9 }],
  });

  s.prop("course", "runs", "11", "danger").prop("model", "learned", "rules of last week", "warning").prop("rules", "returns", "24 days", "accent");
  s.metric("money spent", "$2,200", { tone: "danger", bar: 1 }).metric("wrong answers", "after each change", { tone: "danger" });
  s.mem("real rule", "24 days", "value").mem("the model says", "24 days, until the next change", "error");
  s.step({
    title: "Train again. And again",
    narrative: "Prices and rules change every week, so the team trains every week: 10 more runs, **$2,200** in total. Each one has to be prepared and tested.",
    insight: "The work never ends, because the rules change faster than the training.",
    code: "again",
    active: ["rules", "course", "model"],
    packet: { edge: "rules-course", label: "new rules", tone: "danger" },
    traffic: [0.25, 0.5, 0.75].map((delay) => ({ edge: "course-model", label: "again", tone: "danger" as const, delay })),
  });

  s.prop("rules", "returns", "40 days", "accent").prop("bot", "answers", "24 days (wrong)", "danger").prop("customer", "reads", "24 days (wrong)", "danger");
  s.mem("real rule", "40 days, since this morning", "value").mem("the model says", "24 days, completely sure", "error");
  s.step({
    title: "Still wrong the next morning",
    narrative: "For the holidays it's 40 days, since this morning. The bot tells everyone *24 days*. Customers throw away their right to return, and complain.",
    insight: "Train a model for **how** it answers. Give it the facts at the moment it answers.",
    code: "lost",
    active: ["customer", "bot", "rules"],
    packet: { edge: "customer-bot", label: "24 days", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const fineTuning: PatternDefinition = {
  ...lessonInfo("fineTuning"),
  intent: "Choose the cheapest way that gives the answers you want: a better prompt first, looked-up pages when knowledge is missing, and training when the model needs a lasting habit.",
  controls: [
    {
      type: "select",
      key: "need",
      label: "The bot should",
      options: [
        { value: "style", label: "Sound like us", icon: "message" },
        { value: "facts", label: "Know new rules", icon: "book" },
        { value: "simple", label: "Be brief", icon: "minimize" },
      ],
    },
    { type: "toggle", key: "messy", label: "Messy material", icon: "bug" },
    { type: "toggle", key: "small", label: "Try a small model", icon: "wallet" },
  ],
  defaultConfig: { need: "style", messy: false, small: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/fineTuning"),
  anti: { title: "Train the facts into the model", build: buildAnti },
  guide: {
    useWhen: [
      "**Prompt:** always first. The model can do it and only has to be told, or shown a few examples.",
      "**RAG:** the answer is in your documents, or changes often, or must name its source.",
      "**Fine-tuning:** it still slips after a good prompt, for example with a style or a format, or you want a small, cheap model for one job.",
    ],
    avoidWhen: [
      "Don't fine-tune to teach facts that change. The model can't be edited like a page.",
      "Don't fine-tune without a test and a few hundred good examples. You couldn't tell if it got better.",
      "Don't build RAG for five fixed facts. Write them into the prompt.",
    ],
    related: [
      { id: "prompts", note: "The first step in detail: how to write a note that a model can follow." },
      { id: "rag", note: "The second way in detail: how the right page gets to the model." },
      { id: "llm", note: "What training sets in the first place, and why a model sounds sure when it's wrong." },
    ],
  },
  interview: {
    pitch:
      "I start with the cheapest way and measure. First a **better prompt**: that takes hours and is often enough. If the model fails because it doesn't **know** something, I add **RAG**, so it reads the right page before it answers. If it knows what to do but keeps slipping, for example in style or format, I **fine-tune** it on a few hundred checked examples, usually with **LoRA**. The same test questions before and after decide if it was worth it.",
    followUps: [
      { level: "beginner", q: "What is the difference between RAG and fine-tuning?", a: "RAG changes what the model **reads**: you look up a page and send it along with the question. Fine-tuning changes the model itself, so it changes how it **behaves**. New facts belong in RAG, lasting habits in fine-tuning." },
      { level: "beginner", q: "What is LoRA?", a: "A cheap way to fine-tune. The big model stays frozen, and only a small add-on is trained, often less than 1% of its size. You can keep one add-on per customer or job, and swap them on the same big model." },
      { level: "experienced", q: "How many examples do you need?", a: "For a style or a format, I'd start with a few hundred good ones. Quality counts more than number: if they contradict each other, the model learns the contradiction. I look at where it still fails and add examples for exactly those cases." },
      { level: "experienced", q: "The training score goes up, but the test score goes down. What happened?", a: "The model learns the examples by heart instead of the pattern behind them. This is called **overfitting**. I'd train fewer rounds, add more varied examples, and check that no test question is among them." },
      { level: "experienced", q: "Can you combine them?", a: "Yes, and big products often do. The fine-tuned model gives the style and the format, RAG brings today's facts, and the prompt has the rules for this one task. I'd add them one at a time and measure after each step." },
      { level: "senior", q: "What does a fine-tuned model cost after the launch?", a: "You own it. It's tied to one base model, so when that is retired or a better one comes out, you train and test again. Hosting your own version can cost more than calling a shared one. Not every provider offers training, and some have stopped, so I'd keep the examples and the tests in my own hands." },
      { level: "senior", q: "Can training harm the model?", a: "Yes. It can get worse at things it could do before, and even harmless examples can weaken its safety behaviour. So I test three things: the new skill, a set of general tasks, and risky requests. And I roll out to a few users first." },
    ],
    tradeoffs: [
      "A prompt is quick and easy to undo, but you pay for its tokens on every call, and long rules are followed less well.",
      "RAG keeps facts fresh and shows sources, but adds a search that can fail, and more text per question.",
      "Fine-tuning gives steady behaviour with a short prompt, but it needs examples, tests, and work again for every new base model.",
    ],
    numbers: ["Order of effort: hours for a prompt, days for RAG, weeks for fine-tuning", "LoRA add-on: often less than 1% of the model's size", "Start with a few hundred checked examples, and keep 10–20% for testing"],
  },
  refactor: [
    {
      title: "Stop training the rules into the model",
      narrative: "The line from the shop's rules to the training goes. Rules that change every week don't belong inside a model.",
      insight: "No training can be as fast as an edited page.",
      code: "knowledge",
      cut: ["rules"],
    },
    {
      title: "Test with the same questions",
      narrative: "Twenty fixed questions show how good the bot is now, and after every change.",
      insight: "From here on you choose by numbers, not by feeling.",
      code: "measure",
      add: ["tests"],
      wire: ["tests-bot"],
    },
    {
      title: "Tell it first",
      narrative: "A clear note goes along with every call. Often this is all you need.",
      insight: "It's the cheapest way, and the easiest one to undo.",
      code: "note",
      add: ["note"],
      wire: ["note-bot"],
    },
    {
      title: "Look the facts up",
      narrative: "The rules move to pages that the bot searches before it answers.",
      insight: "A change on the page is in the next answer.",
      code: "lookup",
      add: ["shelf"],
      wire: ["bot-shelf"],
    },
    {
      title: "Keep the course for habits",
      narrative: "Training stays, but only for the style, with checked examples and as a small add-on.",
      insight: "The style of your shop rarely changes, so this work pays off for a long time.",
      code: "train",
      add: ["course"],
      wire: ["course-model"],
    },
  ],
};
