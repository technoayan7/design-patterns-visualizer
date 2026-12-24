import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const GOAL = "Plan my trip to Pune on Friday and mail it to Ravi";
const num = (n: number) => n.toLocaleString("en-US");

function build(config: PatternConfig): SimStep[] {
  const fail = readBool(config, "fail");
  const refuse = readBool(config, "refuse");
  const noLimit = readBool(config, "noLimit");
  const s = new Scene();

  s.infra("meera", 0, 0, { caption: "user", title: "Meera", icon: "user", props: [{ key: "wants", value: "a trip plan" }] });
  s.infra("app", 0, 0, { caption: "your program", title: "Agent loop", icon: "reset", props: [{ key: "round", value: "0" }, { key: "limit", value: noLimit ? "none" : "8 rounds", tone: noLimit ? "danger" : undefined }] });
  s.infra("llm", 0, 0, { caption: "decides what's next", title: "Language model", icon: "brain", props: [{ key: "asks for", value: "—" }] });
  s.infra("calendar", 0, 0, { caption: "tool · reads", title: "Calendar", icon: "timer", props: [{ key: "Friday", value: "?" }] });
  s.infra("search", 0, 0, { caption: "tool · reads", title: "Train search", icon: "search", props: [{ key: "found", value: "—" }] });
  s.infra("mail", 0, 0, { caption: "tool · acts", title: "Send mail", icon: "mail", props: [{ key: "needs", value: "Meera's yes", tone: "warning" }, { key: "sent", value: "0" }] });
  s.edge("meera-app", "meera", "app", { label: "goal" });
  s.edge("app-llm", "app", "llm", { label: "what next?" });
  s.edge("app-calendar", "app", "calendar", { label: "run" });
  s.edge("app-search", "app", "search", { label: "run" });
  s.edge("app-mail", "app", "mail", { label: "run" });

  // Round n reads 300 + 200n tokens: the goal, plus every call and result so far.
  let round = 0;
  let tokens = 0;
  const think = (asks: string) => {
    round++;
    tokens += 300 + 200 * round;
    s.prop("app", "round", round, "accent").prop("llm", "asks for", asks, "accent");
    s.metric("rounds", round, { tone: "accent", bar: Math.min(1, round / 8) }).metric("tokens read", num(tokens), { tone: tokens > 20_000 ? "danger" : "accent" });
  };

  s.mem("goal", GOAL, "ref").mem("conversation", "the goal", "value");
  s.step({
    title: "A goal, not a question",
    narrative: `Meera writes: *“${GOAL}.”* No single answer can do that. It takes facts from her calendar and the train times, and then a mail.`,
    insight: "A chat gives you an answer. An **agent** keeps working until the job is done.",
    code: "goal",
    active: ["meera", "app"],
    packet: { edge: "meera-app", label: "plan my trip" },
  });

  think("calendar");
  s.step({
    title: "Think: what do I need first?",
    narrative: "The app sends the goal and a **list of tools** to the model. The model doesn't answer yet. It asks for one: *“the calendar for Friday, please.”*",
    insight: "The model only **asks** for a tool. It's just text, and nothing has happened so far.",
    code: "think",
    active: ["app", "llm"],
    packet: { edge: "app-llm", label: "goal + 3 tools" },
    traffic: [{ edge: "app-llm", label: "calendar", tone: "success", reverse: true, delay: 0.6 }],
  });

  s.prop("calendar", "Friday", "busy till 15:00", "accent");
  s.step({
    title: "The app runs the tool",
    narrative: "Your code sees the request, checks it and calls the real calendar. Meera is **busy until 15:00**.",
    insight: "The model can't touch anything by itself. Your program decides what really runs.",
    code: "run",
    active: ["app", "calendar"],
    packet: { edge: "app-calendar", label: "Friday?" },
    traffic: [{ edge: "app-calendar", label: "till 15:00", tone: "success", reverse: true, delay: 0.6 }],
  });

  think("train search");
  s.mem("conversation", "goal + 1 result", "new");
  s.step({
    title: "Read the result, choose the next step",
    narrative: "The result is added to the conversation, and the model reads **all of it** again. Now it asks for trains *after 15:00*.",
    insight: "Nobody programmed “calendar first, then trains”. The model chose the next step from what it had just learned.",
    code: "observe",
    active: ["app", "llm"],
    packet: { edge: "app-llm", label: "busy till 15:00" },
    traffic: [{ edge: "app-llm", label: "search trains", tone: "success", reverse: true, delay: 0.6 }],
  });

  if (noLimit) {
    s.prop("search", "found", "sold out", "warning");
    s.step({
      title: "No seats left",
      narrative: "The search says: **sold out** after 15:00. A person would now ask Meera what to do.",
      insight: "Some goals can't be reached. An agent needs a way to give up.",
      code: "run",
      active: ["app", "search"],
      packet: { edge: "app-search", label: "after 15:00" },
      traffic: [{ edge: "app-search", label: "sold out", tone: "warning", reverse: true, delay: 0.6 }],
    });
    think("train search");
    s.mem("conversation", "same search, same answer", "error");
    s.step({
      title: "Try again, and again",
      narrative: "The model wants to be helpful, so it asks for the **same search** once more. It's still sold out, so it tries again.",
      insight: "This loop has no counter, so nothing stops it.",
      code: "observe",
      active: ["app", "llm", "search"],
      packet: { edge: "app-llm", label: "sold out", tone: "warning" },
      traffic: [
        { edge: "app-llm", label: "search trains", reverse: true, delay: 0.25 },
        { edge: "app-search", label: "after 15:00", delay: 0.5 },
        { edge: "app-search", label: "sold out", tone: "warning", reverse: true, delay: 0.75 },
      ],
    });
    for (let n = round; n < 40; n++) think("train search");
    s.mem("conversation", "goal + 39 results", "error");
    s.step({
      title: "Forty rounds later",
      narrative: `Each round reads the whole conversation again, so each one costs more than the last. After 40 rounds that's **${num(tokens)} tokens** for nothing.`,
      insight: "The bill doesn't grow in a straight line: twice the rounds cost about four times as much.",
      code: "cost",
      active: ["app", "llm", "search"],
      packet: { edge: "app-llm", label: "sold out", tone: "danger" },
      traffic: [
        { edge: "app-llm", label: "search trains", tone: "danger", reverse: true, delay: 0.3 },
        { edge: "app-search", label: "after 15:00", tone: "danger", delay: 0.6 },
      ],
    });
    s.prop("app", "round", "stopped at 8", "success").prop("app", "limit", "8 rounds", "success");
    s.metric("rounds", "8", { tone: "success", bar: 1 }).metric("tokens read", "9,600", { tone: "success" });
    s.mem("conversation", "“Sold out after 15:00. What now?”", "new");
    s.step({
      title: "The same day with a limit of 8",
      narrative: "With a step limit, the loop ends after **8 rounds** and 9,600 tokens. The app tells Meera what it found and asks her what to do.",
      insight: "Always set limits for rounds, time and money. “I'm stuck, please help” is a good result.",
      code: "limit",
      active: ["meera", "app"],
      packet: { edge: "meera-app", label: "sold out!", tone: "success", reverse: true },
    });
    return s.steps;
  }

  if (fail) {
    s.prop("search", "found", "error", "danger");
    s.mem("conversation", "goal + 1 result + 1 error", "error");
    s.step({
      title: "The tool fails",
      narrative: "The model wrote the day as *“Friday”*. The train search answers: **error: day must look like 2027-01-08**.",
      insight: "Don't crash and don't hide it. Hand the error text to the model like any other result.",
      code: "error",
      active: ["app", "search"],
      packet: { edge: "app-search", label: "day = Friday" },
      traffic: [{ edge: "app-search", label: "error: bad day", tone: "danger", reverse: true, delay: 0.6 }],
    });
    think("train search");
    s.step({
      title: "It reads the error and fixes it",
      narrative: "The model sees what was wrong and asks again, this time with `2027-01-08`. It took one extra round.",
      insight: "A clear error message is an instruction. “Error 500” would have taught it nothing.",
      code: "think",
      active: ["app", "llm"],
      packet: { edge: "app-llm", label: "error: bad day", tone: "danger" },
      traffic: [{ edge: "app-llm", label: "2027-01-08", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  s.prop("search", "found", "16:10, seats", "success");
  s.step({
    title: "Look up the trains",
    narrative: "The app runs the search. There's a train at **16:10** with free seats, and it fits the calendar.",
    insight: "The time comes from the real timetable, not from the model's memory. That's why it can be trusted.",
    code: "run",
    active: ["app", "search"],
    packet: { edge: "app-search", label: "after 15:00" },
    traffic: [{ edge: "app-search", label: "16:10, seats", tone: "success", reverse: true, delay: 0.6 }],
  });

  think("send mail");
  s.mem("conversation", fail ? "goal + 2 results + 1 error" : "goal + 2 results", "new").mem("wants to send", refuse ? "to: whole team" : "to: Ravi", "ref");
  s.step({
    title: "A risky step: ask first",
    narrative: `The model asks to send a mail to **${refuse ? "the whole team" : "Ravi"}**. A mail can't be taken back, so the app **stops** and shows it to Meera.`,
    insight: "Reading is safe, acting is not. Let tools that send, pay or delete wait for a person.",
    code: "permit",
    active: ["meera", "app", "llm", "mail"],
    packet: { edge: "app-llm", label: "send mail", tone: "warning", reverse: true },
    traffic: [{ edge: "meera-app", label: "OK to send?", tone: "warning", reverse: true, delay: 0.7 }],
  });

  if (refuse) {
    think("send mail");
    s.mem("conversation", "… + “No, only Ravi”", "error").mem("wants to send", "to: Ravi", "new");
    s.step({
      title: "“No, only to Ravi”",
      narrative: "Meera refuses. Her words go back to the model as the tool's result, and it asks again with **only Ravi** as the receiver.",
      insight: "A “no” is information too. The loop goes on, and no wrong mail was sent.",
      code: "permit",
      active: ["meera", "app", "llm"],
      packet: { edge: "meera-app", label: "no, only Ravi", tone: "warning" },
      traffic: [
        { edge: "app-llm", label: "user said no", tone: "warning", delay: 0.4 },
        { edge: "app-llm", label: "to: Ravi", tone: "success", reverse: true, delay: 0.9 },
      ],
    });
  }

  s.prop("mail", "sent", "1, to Ravi", "success");
  s.step({
    title: "Meera says yes, the mail goes out",
    narrative: "She checks the receiver and the text and presses **Send**. Only now does the app run the mail tool.",
    insight: "Show the real thing: who gets it and what it says. Nobody can judge “Allow tool send_mail?”.",
    code: "run",
    active: ["meera", "app", "mail"],
    packet: { edge: "meera-app", label: "yes" },
    traffic: [
      { edge: "app-mail", label: "to: Ravi", delay: 0.4 },
      { edge: "app-mail", label: "sent", tone: "success", reverse: true, delay: 0.9 },
    ],
  });

  think("nothing: done");
  s.prop("meera", "wants", "all done", "success");
  s.step({
    title: "No more tools: done",
    narrative: "The model reads *“sent”* and answers in plain words: *“You're on the 16:10, and Ravi knows.”* It asks for **no tool**, so the loop ends.",
    insight: "That is the whole agent: a loop around a model that ends when it stops asking for tools.",
    code: "done",
    active: ["meera", "app", "llm"],
    packet: { edge: "app-llm", label: "all done", tone: "success", reverse: true },
    traffic: [{ edge: "meera-app", label: "all set", tone: "success", reverse: true, delay: 0.7 }],
  });

  s.step({
    title: "What it cost",
    narrative: `**${round} rounds**, and each one read the whole conversation again: 500 tokens in the first, ${num(300 + 200 * round)} in the last, **${num(tokens)}** in total.`,
    insight: "Every extra round costs time and money. If you already know the steps, write them as normal code instead.",
    code: "cost",
    active: ["app", "llm"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("meera", 0, 0, { caption: "user", title: "Meera", icon: "user", props: [{ key: "wants", value: "a trip plan" }] });
  s.infra("app", 0, 0, { caption: "your program", title: "Chat page", icon: "message", props: [{ key: "tools", value: "none" }] });
  s.infra("llm", 0, 0, { caption: "answers once", title: "Language model", icon: "brain", props: [{ key: "knows", value: "old web pages" }] });
  s.infra("search", 0, 0, { caption: "never asked", title: "Train search", icon: "search", props: [{ key: "Friday", value: "16:10 only" }] });
  s.edge("meera-app", "meera", "app", { label: "goal" });
  s.edge("app-llm", "app", "llm", { label: "one question", variant: "chaos" });

  s.mem("goal", GOAL, "ref");
  s.step({
    title: "One question, one answer",
    narrative: "Meera asks for the same trip. The app passes her words to the model and shows whatever comes back.",
    insight: "The model can only write text here. It has no calendar, no timetable and no mail.",
    code: "ask",
    active: ["meera", "app", "llm"],
    packet: { edge: "meera-app", label: "plan my trip" },
    traffic: [{ edge: "app-llm", label: "plan my trip", delay: 0.6 }],
  });

  s.mem("train", "15:10, from memory", "error");
  s.step({
    title: "It fills the gaps with guesses",
    narrative: "The model once read about a train at **15:10**, so it writes that. It can't look it up, and it doesn't say so.",
    insight: "Without tools, every fact comes from memory, and memory gets old.",
    code: "guess",
    active: ["llm", "search"],
  });

  s.prop("meera", "believes", "15:10, Ravi knows", "danger");
  s.metric("facts checked", "0 of 2", { tone: "danger", bar: 0 });
  s.step({
    title: "“I have mailed Ravi”",
    narrative: "The answer sounds finished: *“Take the 15:10. I have also mailed Ravi.”*",
    insight: "It wrote what a helpful person would say at this point. Saying it isn't the same as doing it.",
    code: "claim",
    active: ["meera", "app", "llm"],
    packet: { edge: "app-llm", label: "15:10, mailed!", tone: "danger", reverse: true },
    traffic: [{ edge: "meera-app", label: "15:10, mailed!", tone: "danger", reverse: true, delay: 0.7 }],
  });

  s.mem("mails really sent", "0", "error");
  s.metric("mails sent", "0", { tone: "danger" });
  s.step({
    title: "No mail was ever sent",
    narrative: "This program has no code that can send mail. Ravi **knows nothing**.",
    insight: "Trust what your tools report, never what the model says it did.",
    code: "check",
    active: ["app"],
  });

  s.prop("meera", "wants", "a refund", "danger");
  s.step({
    title: "Friday afternoon, at the station",
    narrative: "There is no 15:10 on Fridays. The next train leaves at **16:10**, and nobody is waiting for her in Pune.",
    insight: "One look at the timetable would have been enough. The model just had no way to look.",
    code: "station",
    active: ["meera", "search"],
  });
  return s.steps;
}

export const aiAgents: PatternDefinition = {
  ...lessonInfo("aiAgents"),
  intent: "Put a language model in a loop with tools: it picks the next step, your code runs it, and the result decides what comes next.",
  controls: [
    { type: "toggle", key: "fail", label: "A tool fails", icon: "bug" },
    { type: "toggle", key: "refuse", label: "Meera says no", icon: "shield" },
    { type: "toggle", key: "noLimit", label: "No step limit", icon: "reset" },
  ],
  defaultConfig: { fail: false, refuse: false, noLimit: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/aiAgents"),
  anti: { title: "Ask once and hope", build: buildAnti },
  guide: {
    useWhen: [
      "You **can't write the steps down** in advance, because each one depends on the last result: research, support cases, fixing code.",
      "The work needs **real facts or real actions**, and you have tools for them.",
      "It's possible to check the result: a test passes, a person looks at it, a number adds up.",
    ],
    avoidWhen: [
      "The steps are always the same. Write a normal program that calls the model where you need it: cheaper, faster, easier to test.",
      "One good prompt can answer it. Every extra round costs time and money.",
      "A mistake can't be undone and nobody checks. Add approval first, or don't automate it.",
    ],
    related: [
      { id: "mcp", note: "A standard way to plug tools into any agent." },
      { id: "rag", note: "Often one of the tools: search our documents, then go on." },
      { id: "guardrails", note: "What to do when text that a tool brings back tries to trick the agent." },
    ],
  },
  interview: {
    pitch:
      "An agent is a language model **in a loop with tools**. I give it a goal and a list of tools. The model says which tool it wants, my code runs it, and the result goes back into the conversation. That repeats until the model stops asking for tools. Around the loop I put a **step limit**, a person's approval for risky actions, and clear error messages, so the model can fix its own mistakes.",
    followUps: [
      {
        level: "beginner",
        q: "Who runs the tool: the model or the app?",
        a: "The app. The model only writes a request such as *call `calendar` with Friday*. My code checks it, runs the function and sends the result back. So I always decide what can really happen.",
      },
      {
        level: "beginner",
        q: "What's the difference between a chatbot and an agent?",
        a: "A chatbot answers once. An agent can look things up, act and look again, for as many rounds as the job needs. It's the same model, with a loop and tools around it.",
      },
      {
        level: "experienced",
        q: "Workflow or agent?",
        a: "In a **workflow**, my code fixes the steps and calls the model at some of them. In an **agent**, the model picks the steps. I start with a workflow, because it's cheaper and easier to test, and use an agent only when the path really can't be known in advance.",
      },
      {
        level: "experienced",
        q: "How do you write a good tool?",
        a: "Like a function for a new colleague: a clear name, one job, a short description with an example, and few inputs. Return only what's needed, and errors that say how to fix the call. The model sees nothing but that text.",
      },
      {
        level: "experienced",
        q: "The agent gets slow and forgetful after 50 rounds. Why?",
        a: "Every round reads the whole conversation, so it gets longer and more expensive, and important facts drown in old results. Shorten or remove old tool results, summarise the first part, and keep notes in a file or table that it can read again.",
      },
      {
        level: "senior",
        q: "When would you use several agents?",
        a: "When the job splits into parts that don't need each other, such as researching five suppliers. One **orchestrator** cuts up the task, gives each helper its own small conversation, and joins the results. It's faster, but uses many more tokens, and helpers can contradict each other. For work where every step depends on the last, one agent is better.",
      },
      {
        level: "senior",
        q: "How do you know the agent is good enough to ship?",
        a: "I collect 50 or more real tasks and check the **result**, not the path: was the right mail sent, does the plan fit? I also track rounds, cost and how often it gives up. I run the set again for every change to the prompt, tools or model, and log every step so I can replay a failure.",
      },
    ],
    tradeoffs: [
      "An agent handles cases you didn't plan for, but it's slower, costs more and doesn't always take the same path.",
      "Asking a person before each action is safe but tiring, and people start to click yes without reading. Ask only for actions that matter.",
      "A low step limit saves money, but may stop a hard task just before the end.",
    ],
    numbers: [
      "4 rounds here: 500 + 700 + 900 + 1,100 = 3,200 tokens read",
      "40 rounds: 176,000 tokens. Twice the rounds ≈ four times the cost",
      "If each step is right 95% of the time, 10 steps in a row work about 60% of the time",
    ],
  },
  refactor: [
    {
      title: "Give the model tools",
      narrative: "Describe a calendar, a train search and a mail tool to the model, and write the code that runs them.",
      insight: "Fixes the guesses: facts now come from real systems.",
      code: "run",
      cut: ["search"],
      add: ["app", "calendar", "search", "mail"],
      wire: ["app-calendar", "app-search", "app-mail"],
    },
    {
      title: "Put it in a loop",
      narrative: "After each tool call, add the result to the conversation and ask the model again.",
      insight: "Now it can react to what it finds instead of deciding everything at the start.",
      code: "observe",
      cut: ["app-llm"],
      add: ["llm"],
      wire: ["app-llm"],
    },
    {
      title: "Ask before risky actions",
      narrative: "Tools that send, pay or delete wait until Meera has seen the details and says yes.",
      insight: "Fixes “I have mailed Ravi”: a mail is sent only when the tool says so, and only with her yes.",
      code: "permit",
    },
    {
      title: "Set a limit",
      narrative: "Count the rounds, the tokens and the time, and stop with an honest message when one runs out.",
      insight: "A stuck agent now costs a little instead of a lot.",
      code: "limit",
    },
  ],
};
