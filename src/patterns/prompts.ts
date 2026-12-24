import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { NodeProp, PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

type Answer = [value: string, right: boolean];

const TODAY = { caption: "user message", title: "Today's email", icon: "mail" } as const;
const MODEL = { caption: "the new colleague", title: "AI model", icon: "brain" } as const;

function build(config: PatternConfig): SimStep[] {
  const noExamples = readBool(config, "noExamples");
  const broken = readBool(config, "broken");
  const long = readBool(config, "long");
  const s = new Scene();

  /** What the model's ticket says; the metric counts the right fields. */
  const ticket = (looks: string, answers: Answer[]) => {
    const props: NodeProp[] = [{ key: "looks like", value: looks }];
    ["item", "kind", "urgent", "order"].forEach((key, i) => {
      const answer = answers[i];
      props.push(answer ? { key, value: answer[0], tone: answer[1] ? "success" : "danger" } : { key, value: "—" });
    });
    s.patchInfra("model", { props });
    const right = answers.filter((a) => a[1]).length;
    const tone: Tone = right === 4 ? "success" : right >= 2 ? "warning" : "danger";
    s.metric("right fields", `${right} of 4`, { tone, bar: right / 4 });
  };
  const size = (tokens: string, tone?: Tone) => s.metric("briefing", `${tokens} tokens`, { tone });

  s.group("prompt", { title: "The prompt", members: ["sys", "examples", "user"], icon: "message" });
  s.infra("sys", 0, 0, { caption: "system message", title: "Your briefing", icon: "doc", props: [{ key: "says", value: "—" }] });
  s.infra("examples", 0, 0, { caption: "show, don't tell", title: "Examples", icon: "layers", props: [{ key: "pairs", value: "0" }] });
  s.infra("user", 0, 0, { ...TODAY, props: [{ key: "from Sam", value: "broken lid" }, { key: "needs it", value: "before Friday" }] });
  s.infra("tests", 0, 0, { caption: "20 saved emails", title: "Test emails", icon: "flask", props: [{ key: "passed", value: "—" }] });
  s.infra("model", 0, 0, { ...MODEL, props: ["looks like", "item", "kind", "urgent", "order"].map((key) => ({ key, value: "—" })) });
  s.infra("check", 0, 0, { caption: "reads the answer", title: "Your code", icon: "code", props: [{ key: "JSON", value: "—" }] });
  s.infra("tickets", 0, 0, { caption: "for the team", title: "Tickets", icon: "database", props: [{ key: "Sam", value: "—" }] });
  s.edge("sys-model", "sys", "model");
  s.edge("examples-model", "examples", "model");
  s.edge("user-model", "user", "model");
  s.edge("tests-model", "tests", "model");
  s.edge("model-check", "model", "check");
  s.edge("check-tickets", "check", "tickets");

  s.mem("the email", "My new kettle came with a broken lid. I need it before Friday! Sam", "ref");
  s.step({
    title: "A new colleague, first day",
    narrative: "Your kettle shop gets this email from Sam. An AI should turn it into a **ticket** with four fields: item, kind, urgent and order.",
    insight: "It's like a bright new colleague: very capable, but it knows nothing about your shop. What you tell it is the **prompt**.",
    code: "email",
    active: ["user", "model"],
    packet: { edge: "user-model", label: "Sam's email" },
    traffic: [{ edge: "model-check", label: "a ticket?", delay: 0.8 }],
  });

  s.prop("sys", "says", "Handle this", "warning");
  ticket("a letter", []);
  size("4");
  s.step({
    title: "A vague briefing",
    narrative: "You only write *Handle this email*. The AI writes Sam a kind letter. That's nice, but you wanted a ticket.",
    insight: "The AI did what you said, not what you meant. It had to guess, and a colleague would have too.",
    code: "vague",
    active: ["sys", "user", "model"],
    packet: { edge: "sys-model", label: "Handle this" },
    traffic: [
      { edge: "user-model", label: "Sam's email", delay: 0.1 },
      { edge: "model-check", label: "Dear Sam, …", tone: "danger", delay: 0.9 },
    ],
  });

  s.patchInfra("sys", { props: [{ key: "goal", value: "email → ticket", tone: "accent" }] });
  ticket("a sentence", [["kettle", true], ["lid problem", false], ["—", false], ["—", false]]);
  size("20");
  s.step({
    title: "Say the role and the goal",
    narrative: "*You sort the mail of a kettle shop. Turn each email into a ticket.* Now it writes a short note about a kettle.",
    insight: "One line about who it is and what you need already removes most wrong guesses.",
    code: "goal",
    active: ["sys", "model"],
    packet: { edge: "sys-model", label: "role + goal" },
    traffic: [{ edge: "model-check", label: "a kettle …", tone: "warning", delay: 0.8 }],
  });

  s.prop("sys", "kinds", "4", "accent");
  ticket("a sentence", [["kettle", true], ["broken", true], ["—", false], ["—", false]]);
  size("70");
  s.step({
    title: "Add what only you know",
    narrative: "Your shop sorts emails into four kinds: *broken, late, question, other*. You list them and explain each one. *Lid problem* becomes **broken**.",
    insight: "This is the context. If a new colleague would have to ask, write it down.",
    code: "context",
    active: ["sys", "model"],
    packet: { edge: "sys-model", label: "4 kinds" },
    traffic: [{ edge: "model-check", label: "broken", tone: "warning", delay: 0.8 }],
  });

  s.prop("sys", "answer as", "JSON, 4 fields", "accent");
  ticket("JSON", [["kettle", true], ["broken", true], ["false", false], ["10001", false]]);
  size("120");
  s.prop("check", "JSON", "can read it", "success");
  s.mem("the answer", '{"item": "kettle", "kind": "broken", "urgent": false, "order": "10001"}', "value");
  s.step({
    title: "Say how the answer should look",
    narrative: "You ask for **JSON** and name the four fields. Now your code can read the answer. But two fields are wrong: Sam is in a hurry, and he never gave an order number.",
    insight: "A clear format makes the answer readable. It doesn't make it true.",
    code: "format",
    active: ["sys", "model", "check"],
    packet: { edge: "sys-model", label: "JSON, 4 fields" },
    traffic: [{ edge: "model-check", label: "{ … }", tone: "warning", delay: 0.8 }],
  });

  const urgent: Answer = noExamples ? ["false", false] : ["true", true];
  const urgentJson = noExamples ? "false" : "true";
  if (noExamples) {
    s.prop("examples", "pairs", "0, skipped", "warning");
    s.step({
      title: "You skip the examples",
      narrative: "You think *urgent* explains itself. But the AI looks for the word *urgent*, and Sam only wrote *before Friday*. The field stays wrong.",
      insight: "Some rules are hard to put into words and easy to show. That's what examples are for.",
      code: "examples",
      active: ["examples", "model"],
      packet: { edge: "model-check", label: "urgent: false", tone: "danger" },
    });
  } else {
    s.prop("examples", "pairs", "2", "accent").prop("examples", "by Monday", "urgent");
    ticket("JSON", [["kettle", true], ["broken", true], urgent, ["10001", false]]);
    size("220");
    s.mem("the answer", '{"item": "kettle", "kind": "broken", "urgent": true, "order": "10001"}', "value");
    s.step({
      title: "Show two examples",
      narrative: "You add two old emails, each with its perfect ticket. In one, *a gift for Monday* counts as urgent. So the AI sees that *before Friday* does too.",
      insight: "This is called **few-shot**. The model isn't trained by it: it reads the examples again with every call.",
      code: "examples",
      active: ["examples", "model"],
      packet: { edge: "examples-model", label: "2 examples" },
      traffic: [{ edge: "model-check", label: "urgent: true", tone: "success", delay: 0.8 }],
    });
  }

  const full = noExamples ? "150" : "250";
  const finalAnswer = () => ticket("JSON", [["kettle", true], ["broken", true], urgent, ["null", true]]);
  const finalJson = `{"item": "kettle", "kind": "broken", "urgent": ${urgentJson}, "order": null}`;
  s.prop("sys", "not in email", "write null", "accent");
  finalAnswer();
  size(full);
  s.mem("the answer", finalJson, "value");
  s.step({
    title: "Allow “I don't know”",
    narrative: "Order number 10001 was **made up**. You add: *If something isn't in the email, write null.* Now the field is honestly empty, and someone can ask Sam.",
    insight: "If a field must be filled and there's no way out, a model often fills it with a guess.",
    code: "unsure",
    active: ["sys", "model"],
    packet: { edge: "sys-model", label: "or write null" },
    traffic: [{ edge: "model-check", label: "order: null", tone: "success", delay: 0.8 }],
  });

  s.mem("system message", "the same for every email", "ref").mem("user message", "today's email, only information", "ref");
  s.step({
    title: "Lasting rules here, today's email there",
    narrative: "The rules go into the **system message** and stay the same. Each new email goes into the **user message**, between `<email>` marks.",
    insight: "The marks show where the customer's words begin and end. That helps against tricks in an email, but it isn't a lock.",
    code: "roles",
    active: noExamples ? ["sys", "user", "model"] : ["sys", "examples", "user", "model"],
    packet: { edge: "sys-model", label: "rules" },
    traffic: [
      ...(noExamples ? [] : [{ edge: "examples-model", label: "examples", delay: 0.1 }]),
      { edge: "user-model", label: "<email> … </email>", delay: 0.45 },
    ],
  });

  if (long) {
    s.prop("sys", "handbook", "60 pages", "danger");
    ticket("JSON", [["kettle", true], ["broken", true], urgent, ["10001", false]]);
    size("40,000", "danger");
    s.mem("the answer", finalJson.replace("null", '"10001"'), "error");
    s.step({
      title: "“Let's add the whole handbook”",
      narrative: "To be safe, someone pastes 60 pages into the briefing: holidays, parking, coffee. The small rule about *null* gets lost, and the invented number is back.",
      insight: "More text isn't more help. You pay for all of it with every email, and the important line is easier to miss.",
      code: "long",
      active: ["sys", "model"],
      packet: { edge: "sys-model", label: "60 pages", tone: "danger" },
      traffic: [{ edge: "model-check", label: "order: 10001", tone: "danger", delay: 0.8 }],
    });
    s.prop("sys", "handbook", "not needed", "success");
    finalAnswer();
    size(full, "success");
    s.mem("the answer", finalJson, "value");
    s.step({
      title: "Send only what this task needs",
      narrative: `The handbook goes out again: 40,000 tokens become ${full}. If an email needs one page of it, your code looks up that page.`,
      insight: "Choosing what the model gets to see is called **context engineering**.",
      code: "unsure",
      active: ["sys", "model"],
      packet: { edge: "sys-model", label: `${full} tokens`, tone: "success" },
      traffic: [{ edge: "model-check", label: "order: null", tone: "success", delay: 0.8 }],
    });
  }

  if (broken) {
    s.patchInfra("model", { props: [{ key: "looks like", value: "text + JSON", tone: "danger" }, ...["item", "kind", "urgent", "order"].map((key) => ({ key, value: "?" }))] });
    s.metric("right fields", "can't read it", { tone: "danger", bar: 0 });
    s.prop("check", "JSON", "broken", "danger").prop("check", "try", "1 of 2");
    s.mem("the answer", `Here you go: ${finalJson}`, "error");
    s.step({
      title: "This time the JSON is broken",
      narrative: "The AI politely starts with *Here you go:*. For a person that's fine. Your code stops at the first letter: this isn't JSON.",
      insight: "The same prompt can give a different answer next time. So the code checks **every** answer.",
      code: "check",
      active: ["model", "check"],
      packet: { edge: "model-check", label: "Here you go: …", tone: "danger" },
    });
    finalAnswer();
    s.prop("check", "JSON", "valid", "success").prop("check", "try", "2 of 2");
    s.mem("the answer", finalJson, "value");
    s.step({
      title: "Show it the error, ask once more",
      narrative: "Your code sends the answer back with the error and *Send only the JSON*. The second answer is fine. If it weren't, a person would take over.",
      insight: "One retry fixes most slips. Without a limit you would pay for tries forever.",
      code: "retry",
      active: ["check", "model"],
      packet: { edge: "model-check", label: "not JSON", tone: "warning", reverse: true },
      traffic: [{ edge: "model-check", label: "{ … }", tone: "success", delay: 0.9 }],
    });
  }

  s.prop("check", "JSON", "valid", "success");
  s.prop("tickets", "Sam", noExamples ? "saved, not urgent" : "saved, urgent", noExamples ? "danger" : "success");
  s.step({
    title: noExamples ? "Valid, saved, and still wrong" : "Check first, then save",
    narrative: noExamples
      ? "The JSON is valid, so the ticket is saved. But it says *not urgent*. Sam's new kettle goes out next week, too late."
      : "Your code checks that the JSON is valid and has all four fields. Then it saves the ticket, and the team sends Sam a new kettle today.",
    insight: noExamples
      ? "A check finds a broken form, not a wrong answer. For that you need tests."
      : "Many providers can force the answer into your JSON form. Turn that on, and still check: an answer can be cut off or refused.",
    code: broken ? "retry" : "check",
    active: ["model", "check", "tickets"],
    packet: { edge: "model-check", label: "{ … }", tone: noExamples ? "warning" : "success" },
    traffic: [{ edge: "check-tickets", label: noExamples ? "not urgent" : "urgent ticket", tone: noExamples ? "danger" : "success", delay: 0.7 }],
  });

  const passed = noExamples ? 14 : 19;
  const tone: Tone = noExamples ? "warning" : "success";
  s.prop("tests", "passed", `${passed} of 20`, tone).prop("sys", "version", "2", "accent");
  s.metric("test emails", `${passed} of 20`, { tone, bar: passed / 20 });
  s.mem("version 1", "goal, kinds, JSON: 8 of 20", "value").mem("version 2", `${noExamples ? "+ null rule" : "+ examples, null rule"}: ${passed} of 20`, "new");
  s.step({
    title: "Test it like code",
    narrative: noExamples
      ? "You keep 20 old emails with the right tickets. Version 1 passed 8, version 2 passes **14**. Five of the misses are about *urgent*: exactly what an example would show."
      : "You keep 20 old emails with the right tickets. Version 1, without examples and the null rule, passed 8. Version 2 passes **19**.",
    insight: "Every change gets a version number and the same test. A new word can fix one email and break three others.",
    code: "tests",
    active: ["tests", "sys", "model"],
    packet: { edge: "tests-model", label: "20 emails" },
    traffic: [
      { edge: "sys-model", label: "version 2", delay: 0.1 },
      { edge: "tests-model", label: `${passed} right`, tone, reverse: true, delay: 0.9 },
    ],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("sys", 0, 0, { caption: "one line", title: "Your briefing", icon: "doc", props: [{ key: "says", value: "Handle this" }] });
  s.infra("user", 0, 0, { ...TODAY, props: [{ key: "from", value: "Priya" }, { key: "order no.", value: "2417" }] });
  s.infra("model", 0, 0, { ...MODEL, props: [{ key: "writes", value: "a letter" }] });
  s.infra("check", 0, 0, { caption: "searches the letter", title: "Your code", icon: "code", props: [{ key: "finds", value: "2417", tone: "success" }] });
  s.infra("tickets", 0, 0, { caption: "for the team", title: "Tickets", icon: "database", props: [{ key: "Priya", value: "2417", tone: "success" }] });
  s.edge("sys-model", "sys", "model", { variant: "chaos" });
  s.edge("user-model", "user", "model");
  s.edge("model-check", "model", "check", { variant: "chaos" });
  s.edge("check-tickets", "check", "tickets");

  s.metric("wrong tickets", "0 so far", { tone: "success" });
  s.mem("the prompt", "Handle this email: …", "ref").mem("the answer", "Dear Priya, your order 2417 is late, sorry!", "value");
  s.step({
    title: "One line, and it works",
    narrative: "You write *Handle this email* and add Priya's mail. The AI answers with a letter. Your code takes the word after *order*: 2417. Done!",
    insight: "One good answer feels like proof. It's only one email.",
    code: "ask",
    active: ["sys", "user", "model", "check", "tickets"],
    packet: { edge: "user-model", label: "Where is 2417?" },
    traffic: [{ edge: "sys-model", label: "Handle this" }, { edge: "model-check", label: "Dear Priya, …", delay: 0.6 }, { edge: "check-tickets", label: "2417", tone: "success", delay: 1 }],
  });

  s.patchInfra("user", { props: [{ key: "from", value: "Sam" }, { key: "order no.", value: "not given", tone: "warning" }] });
  s.prop("check", "finds", "“number?”", "danger").prop("tickets", "Sam", "“number?”", "danger");
  s.metric("wrong tickets", "1", { tone: "danger" });
  s.mem("the answer", "Dear Sam, so sorry! What is your order number?", "error");
  s.step({
    title: "The next letter sounds different",
    narrative: "Sam gave no order number, so the AI asks him: *What is your order number?* Your code takes the word after *order*. The ticket now says **number?**",
    insight: "A letter is made for people. Its words change every time, so code can't rely on them.",
    code: "cut",
    active: ["model", "check", "tickets"],
    packet: { edge: "model-check", label: "order number?", tone: "danger" },
    traffic: [{ edge: "check-tickets", label: "“number?”", tone: "danger", delay: 0.6 }],
  });

  s.prop("sys", "says", "ALWAYS give it!!!", "danger").prop("model", "writes", "a made-up number", "danger").prop("check", "finds", "10001", "danger").prop("tickets", "Sam", "10001", "danger");
  s.metric("wrong tickets", "1, looks fine", { tone: "danger" });
  s.mem("the prompt", "IMPORTANT!!! ALWAYS give the order number", "error").mem("the answer", "Dear customer, your order 10001 is on its way!", "error");
  s.step({
    title: "Shout at it",
    narrative: "You add *IMPORTANT!!! ALWAYS give the order number*, directly in the live shop. The AI obeys and **makes one up**: 10001.",
    insight: "Now the mistake looks like a real number, so nobody notices it. That's worse than before.",
    code: "shout",
    active: ["sys", "model", "check"],
    packet: { edge: "sys-model", label: "ALWAYS!!!", tone: "danger" },
    traffic: [{ edge: "model-check", label: "order 10001", tone: "danger", delay: 0.7 }],
  });

  s.patchInfra("user", { props: [{ key: "from", value: "Ali" }, { key: "asks", value: "red kettles?" }] });
  s.prop("tickets", "Ali", "10001", "danger");
  s.metric("wrong tickets", "2, look fine", { tone: "danger" });
  s.step({
    title: "One fix breaks another email",
    narrative: "Ali only asks if you sell red kettles. He has no order at all, but the AI must *always* give a number. His ticket says 10001 too.",
    insight: "There are no saved test emails, so nobody sees what the new line does to all the others.",
    code: "spread",
    active: ["model", "check", "tickets"],
    packet: { edge: "model-check", label: "order 10001", tone: "danger" },
    traffic: [{ edge: "check-tickets", label: "10001", tone: "danger", delay: 0.6 }],
  });

  s.infra("rossi", 0, 0, { caption: "owner of 10001", title: "Mr. Rossi", icon: "user", props: [{ key: "gets", value: "Sam's kettle", tone: "danger" }] });
  s.edge("tickets-rossi", "tickets", "rossi", { variant: "chaos" });
  s.mem("order 10001", "belongs to Mr. Rossi", "error");
  s.step({
    title: "The wrong man gets a kettle",
    narrative: "Order 10001 really exists: it's Mr. Rossi's. The team sends **him** the new kettle. On Friday Sam still has the broken one, and he's angry.",
    insight: "The AI was never told that *not given* is a good answer.",
    code: "lost",
    active: ["tickets", "rossi"],
    packet: { edge: "tickets-rossi", label: "new kettle", tone: "danger" },
  });
  return s.steps;
}

export const prompts: PatternDefinition = {
  ...lessonInfo("prompts"),
  intent: "Tell the model what a new colleague would need: the role and goal, what only you know, a few examples, the form of the answer, and what to do when it isn't sure.",
  controls: [
    { type: "toggle", key: "noExamples", label: "Skip the examples", icon: "layers" },
    { type: "toggle", key: "broken", label: "Broken JSON", icon: "bug" },
    { type: "toggle", key: "long", label: "Add 60 pages", icon: "book" },
  ],
  defaultConfig: { noExamples: false, broken: false, long: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/prompts"),
  anti: { title: "One vague line, and hope", build: buildAnti },
  guide: {
    useWhen: [
      "Always, as the first step. A clear briefing is the quickest and cheapest way to better answers.",
      "Your code reads the answer. Then it needs a fixed form, a check, and a plan for when the check fails.",
      "The same task runs many times. Then keep the prompt with your code, with a version and test emails.",
    ],
    avoidWhen: [
      "A few lines of ordinary code can do it, such as adding up prices. Code is cheaper and always gives the same result.",
      "The model lacks knowledge that changes often. Look it up and send it along, instead of writing it all into the prompt.",
      "As the only protection. Words in a prompt can be ignored or tricked, so real limits belong in your code.",
    ],
    related: [
      { id: "llm", note: "Why a model guesses so convincingly, and why the same prompt can give two answers." },
      { id: "guardrails", note: "What to do when an email contains orders for your AI." },
      { id: "aiAgents", note: "The next step: the model may also use tools and work in several rounds." },
    ],
  },
  interview: {
    pitch:
      "I write a prompt like a **briefing for a new colleague**: the role and the goal, the context only we know, two or three **examples**, the exact **form of the answer**, and what to do when something is missing. Lasting rules go into the **system message**, today's input into the **user message**, clearly marked as data. My code checks every answer, retries once with the error, and then hands over to a person. The prompt has a version, and every change runs against the same test cases.",
    followUps: [
      { level: "beginner", q: "What is the difference between a system message and a user message?", a: "The system message holds the lasting rules: role, goal, format. The user message holds today's input. Models are trained to give the system message more weight, but it's no hard lock. Some providers call it the developer message." },
      { level: "beginner", q: "What does few-shot mean?", a: "You put a few solved examples into the prompt, and the model follows the pattern. It isn't training: nothing in the model changes, and the examples are sent again with every call. Zero-shot means without examples." },
      { level: "experienced", q: "How do you make sure that you get valid JSON?", a: "I turn on the provider's **structured output**, which holds the model to my JSON schema. I still check the answer, because it can be cut off or refused. Where that feature is missing, I describe the format, parse the answer, and retry once with the error message." },
      { level: "experienced", q: "How do you stop a model from making things up?", a: "You can't stop it completely, but you can make it rarer. I allow *not given* as an answer, send the source text along, and ask it to use only that. Then my code checks what can be checked, for example if the order number really appears in the email." },
      { level: "experienced", q: "Which examples do you choose?", a: "Different ones, and the difficult cases first: a missing number, a hurry without the word urgent. The model copies everything it sees, so if all examples are urgent, too many answers will be. They must not be among the test cases." },
      { level: "senior", q: "What is context engineering?", a: "Deciding what the model sees at each call: rules, examples, looked-up pages, earlier messages, tool results. The space is limited, and models miss things in long texts. So I want the smallest set that is enough. Old messages get summed up, and pages are looked up only when needed." },
      { level: "senior", q: "How do you change a prompt safely in production?", a: "Like code. It lives in the repository, has a version, and gets a review. Test cases from real, cleaned-up traffic run before each release and each change of model. Then a small part of the users gets it first, and the version is in every log line, so I can compare and go back." },
    ],
    tradeoffs: [
      "Examples make answers steadier, but they cost tokens on every call, and the model copies their habits too.",
      "A strict format is easy for code to read, but a required field without a way out invites made-up values.",
      "Longer prompts cover more cases, but cost more, and single rules are followed less reliably.",
    ],
    numbers: ["Start with 2–5 varied examples", "One retry, then a person", "20 test cases are a start, a few hundred are better"],
  },
  refactor: [
    {
      title: "Stop sending guesses to customers",
      narrative: "The line from the tickets to Mr. Rossi goes. A number that nobody checked must not send a parcel.",
      insight: "An answer from a model is a suggestion until something has checked it.",
      code: "check",
      cut: ["rossi"],
    },
    {
      title: "Write a real briefing",
      narrative: "Role, goal, the four kinds, the form of the answer, and *write null* if something is missing.",
      insight: "No capital letters are needed when the rule itself is clear.",
      code: "goal",
      add: ["sys", "user", "prompt"],
      wire: ["sys-model", "user-model"],
    },
    {
      title: "Ask for JSON and check it",
      narrative: "The code no longer searches in a letter. It reads four named fields, and asks once more if they are broken.",
      insight: "Names in JSON stay the same, however friendly the model feels today.",
      code: "format",
      add: ["model", "check", "tickets"],
      wire: ["model-check", "check-tickets"],
    },
    {
      title: "Show two examples",
      narrative: "Two old emails with their perfect tickets show what *urgent* means in your shop.",
      insight: "Showing takes two lines where explaining would take ten.",
      code: "examples",
      add: ["examples"],
      wire: ["examples-model"],
    },
    {
      title: "Test every change",
      narrative: "Twenty saved emails run against each new version, before a customer sees it.",
      insight: "Now you know if a new line helps, and what it breaks.",
      code: "tests",
      add: ["tests"],
      wire: ["tests-model"],
    },
  ],
};
