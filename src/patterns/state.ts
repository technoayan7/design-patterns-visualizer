import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

type StateId = "idle" | "hasCoin" | "soldOut";
type Action = "coin" | "press";
const STORIES = ["buy", "noCoin", "soldOut"] as const;
type Story = (typeof STORIES)[number];

const TITLE: Record<StateId, string> = { idle: "Idle", hasCoin: "HasCoin", soldOut: "SoldOut" };
const PLAN: Record<Story, { cans: number; actions: Action[] }> = {
  buy: { cans: 2, actions: ["coin", "press"] },
  noCoin: { cans: 2, actions: ["press", "coin", "press"] },
  soldOut: { cans: 1, actions: ["coin", "press", "coin"] },
};
const METHOD: Record<Action, string> = { coin: "insertCoin()", press: "pressButton()" };

function build(config: PatternConfig): SimStep[] {
  const story = readString(config, "story", STORIES, "buy");
  const plan = PLAN[story];
  const s = new Scene();
  let current: StateId = "idle";
  let cans = plan.cans;

  const mark = (next: StateId) => {
    current = next;
    for (const id of ["idle", "hasCoin", "soldOut"] as StateId[]) {
      s.prop(id, "current", id === next ? "yes" : "no", id === next ? "success" : "neutral");
      s.patch(id, { tone: id === next ? "success" : undefined });
    }
    s.prop("machine", "state", TITLE[next], "accent");
    s.mem("machine.state", `${TITLE[next]}()`, "ref");
  };

  s.uml("customer", -400, 0, { title: "Customer", stereotype: "client", icon: "cart", methods: [] });
  s.uml("machine", 0, 0, {
    title: "VendingMachine",
    stereotype: "class",
    icon: "box",
    note: "passes every button to its state",
    props: [
      { key: "state", value: "Idle" },
      { key: "cans", value: String(cans) },
    ],
    methods: ["insertCoin()", "pressButton()", "setState()"],
  });
  const stateNote: Record<StateId, string> = { idle: "waiting for a coin", hasCoin: "coin inside", soldOut: "no cans left" };
  for (const id of ["idle", "hasCoin", "soldOut"] as StateId[]) {
    s.uml(id, 400, 0, { title: TITLE[id], stereotype: "class", icon: id === "soldOut" ? "lock" : id === "hasCoin" ? "wallet" : "zap", note: stateNote[id], methods: ["insertCoin()", "pressButton()"] });
    s.edge(`machine-${id}`, "machine", id, { label: "delegates" });
  }
  s.edge("customer-machine", "customer", "machine");
  s.edge("idle-hasCoin", "idle", "hasCoin", { label: "coin in" });
  s.edge("hasCoin-idle", "hasCoin", "idle", { label: "drink out" });
  s.edge("hasCoin-soldOut", "hasCoin", "soldOut", { label: "last can" });
  mark("idle");
  s.mem("cans", cans);
  s.step({
    title: `A vending machine with ${cans} can${cans === 1 ? "" : "s"}`,
    narrative: "The machine starts in the **Idle** state. Each state is its own small class with the same two buttons.",
    insight: "The machine itself has no `if (status == ...)` anywhere.",
    code: "new",
    active: ["machine", "idle"],
  });

  for (const action of plan.actions) {
    const from = current;
    s.step({
      title: action === "coin" ? "Customer inserts a coin" : "Customer presses the button",
      narrative: `\`machine.${METHOD[action]}\` doesn't decide anything. It just asks the current state (**${TITLE[from]}**) to handle it.`,
      insight: "Same button, different behaviour, depending on which state object is plugged in.",
      code: action === "coin" ? "delegate-coin" : "delegate-press",
      active: ["customer", "machine", from],
      packet: { edge: "customer-machine", label: METHOD[action] },
      calls: { machine: METHOD[action] },
    });

    let code = "idle-press";
    let title = "";
    let narrative = "";
    let tone: Tone = "warning";
    let next: StateId | null = null;
    let nextCode = "set-state";
    if (from === "idle" && action === "coin") {
      code = "idle-coin";
      title = "Idle: \"Coin accepted\"";
      narrative = "Idle takes the coin and tells the machine to switch to **HasCoin**.";
      tone = "success";
      next = "hasCoin";
    } else if (from === "idle") {
      title = "Idle: \"Insert a coin first\"";
      narrative = "No coin, no drink. Idle politely refuses and stays Idle.";
    } else if (from === "hasCoin" && action === "press") {
      cans -= 1;
      s.prop("machine", "cans", cans, cans ? "success" : "danger");
      s.mem("cans", cans);
      code = "dispense";
      title = "HasCoin: \"Here is your drink\"";
      narrative = `A can drops out. ${cans} left.`;
      tone = "success";
      next = cans > 0 ? "idle" : "soldOut";
      nextCode = "next";
    } else if (from === "hasCoin") {
      code = "dispense";
      title = "HasCoin: \"Already have a coin\"";
      narrative = "One coin is enough.";
    } else {
      code = "soldout-coin";
      title = "SoldOut: \"Sold out, coin returned\"";
      narrative = "The same *insert coin* button now gives your coin back, because SoldOut handles it.";
      tone = "danger";
    }
    s.step({
      title,
      narrative,
      insight: "Each state only knows its own rules. Small, easy to read, easy to test.",
      code,
      active: ["machine", from],
      packet: { edge: `machine-${from}`, label: METHOD[action], tone },
      calls: { machine: METHOD[action], [from]: METHOD[action] },
    });
    if (next) {
      const edge = `${from}-${next}`;
      mark(next);
      s.step({
        title: `Switch to ${TITLE[next]}`,
        narrative: `${TITLE[from]} calls \`machine.setState(new ${TITLE[next]}())\`. The next button press will go to ${TITLE[next]}.`,
        insight: "States decide what comes next, so the machine never needs a big switch.",
        code: nextCode,
        active: ["machine", from, next],
        packet: { edge, label: `setState(${TITLE[next]})`, tone: "success" },
        calls: { machine: "setState()" },
      });
    }
  }

  s.step({
    title: `Ends in ${TITLE[current]}`,
    narrative: "Adding a *Maintenance* mode later means adding one new state class. The others don't change.",
    insight: "Behaviour that depends on \"what mode am I in\" lives in the mode itself.",
    code: "set-state",
    active: ["machine", current],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("customer", -400, 0, { title: "Customer", stereotype: "client", icon: "cart", methods: [] });
  s.uml("machine", 0, 0, {
    title: "VendingMachine",
    stereotype: "god",
    icon: "box",
    tone: "danger",
    note: "a switch in every method",
    props: [
      { key: "status", value: "\"IDLE\"" },
      { key: "cans", value: "1" },
    ],
    methods: ["insertCoin()", "pressButton()"],
  });
  s.edge("c-m", "customer", "machine", { variant: "chaos" });
  s.step({
    title: "Status is just a string",
    narrative: "The machine keeps `status = \"IDLE\"` and every method checks it.",
    insight: "A typo like `\"IDEL\"` compiles fine and silently breaks.",
    code: "fields",
    active: ["machine"],
  });
  s.step({
    title: "Customer uses the machine",
    narrative: "Insert a coin, press the button, insert another coin.",
    insight: "Looks simple from the outside.",
    code: "run",
    active: ["customer", "machine"],
    packet: { edge: "c-m", label: "insertCoin()", tone: "danger" },
  });
  s.prop("machine", "status", "\"HAS_COIN\"", "warning");
  s.step({
    title: "insertCoin(): switch on status",
    narrative: "`case \"IDLE\"`, `case \"HAS_COIN\"`, `default` (sold out). Three cases in one method.",
    insight: "Every mode's rules are mixed together.",
    code: "coin",
    active: ["machine"],
    calls: { machine: "insertCoin()" },
  });
  s.prop("machine", "status", "\"SOLD_OUT\"", "danger").prop("machine", "cans", "0", "danger");
  s.step({
    title: "pressButton(): the same switch again",
    narrative: "The same three cases, copied into another method, each deciding the next status by hand.",
    insight: "Rules for one mode are spread over every method.",
    code: "press",
    active: ["machine"],
    calls: { machine: "pressButton()" },
  });
  s.uml("maintenance", 400, 0, {
    title: "MAINTENANCE?",
    stereotype: "class",
    icon: "settings",
    ghost: true,
    tone: "danger",
    props: [{ key: "status", value: "edit every switch", tone: "danger" }],
  });
  s.edge("m-maint", "machine", "maintenance", { variant: "chaos" });
  s.mem("switches to edit", "2 (and growing)", "error");
  s.step({
    title: "Add a Maintenance mode",
    narrative: "Now every switch needs a new case. Miss one and the machine hands out free drinks.",
    insight: "Each new mode touches every method. That's how these classes rot.",
    code: "edit",
    active: ["machine", "maintenance"],
    packet: { edge: "m-maint", label: "new case?", tone: "danger" },
  });
  return s.steps;
}

export const state: PatternDefinition = {
  id: "state",
  name: "State",
  category: "behavioral",
  tagline: "Vending machine → each mode is its own class",
  intent: "Let an object change how it behaves when its mode changes, by handing each button press to a small class for the current mode. Like a vending machine: the same button does different things when it's idle, has a coin, or is sold out.",
  defaultConfig: { story: "buy" },
  controls: [
    {
      type: "select",
      key: "story",
      label: "What happens",
      options: [
        { value: "buy", label: "Normal purchase", icon: "cart" },
        { value: "noCoin", label: "Press without coin", icon: "zap" },
        { value: "soldOut", label: "Last can sells out", icon: "lock" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: { nodes: [[10, 30], [40, 30], [80, 10], [80, 30], [80, 50]], edges: [[0, 1], [1, 2], [1, 3], [1, 4]] },
  snippets: () => import("./snippets/state"),
  anti: {
    title: "One big switch on a status string",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "An object acts differently depending on its mode, and the same `if (status == ...)` shows up in many methods (like a music player: playing, paused, stopped).",
      "Modes change in clear steps, and each step decides what comes next.",
      "You expect to add new modes later.",
    ],
    avoidWhen: [
      "There are only two modes and one method: a simple `if` is clearer.",
      "Modes almost never change behaviour, they're just labels: keep an enum.",
      "You just want to pick an algorithm from outside: that's **Strategy**.",
    ],
    related: [
      { id: "strategy", note: "Same shape, but the caller picks a Strategy; States switch themselves." },
      { id: "singleton", note: "States with no data can be shared single instances." },
      { id: "circuitBreaker", note: "A circuit breaker is a State machine: closed, open, half-open." },
    ],
  },
  interview: {
    pitch:
      "State puts the rules for each **mode** into its own class. A vending machine can be `Idle`, `HasCoin` or `SoldOut`. The buttons are the same, but each state answers them in its own way and **decides which state comes next**. The machine just passes the button press to the current state, so there's no big `switch`.",
    followUps: [
      {
        level: "beginner",
        q: "What does \"same button, different behaviour\" mean?",
        a: "Press the button with no coin, and the machine asks for a coin. Press it after paying, and you get a drink. The button is the same. The current **state** decides what it does.",
      },
      {
        level: "beginner",
        q: "What was wrong with using `status = \"IDLE\"` and a `switch`?",
        a: "Every method needs the same `switch`. A new mode, like *Maintenance*, means changing all of them. Miss one and the machine gives away free drinks. A typo in the text isn't caught either.",
      },
      {
        level: "experienced",
        q: "State vs Strategy?",
        a: "They look the same in code. With **Strategy**, someone **outside** picks the option, such as car or bike, and it usually stays. With **State**, the states **switch themselves** as things happen, and they know about each other.",
      },
      {
        level: "experienced",
        q: "Who should decide the next state: the state or the machine?",
        a: "If each state decides, the rules sit next to the behaviour, but states depend on each other. If the machine has a **table** of allowed moves, you see the whole flow at once. With many states, a table is easier to check and to draw.",
      },
      {
        level: "senior",
        q: "How would you model an order that moves from *paid* to *shipped* across many servers?",
        a: "Keep the state in the **database**, not in an object. Change it with one safe update: `UPDATE … SET status = 'shipped' WHERE id = 7 AND status = 'paid'`. If no row changed, someone else moved it first. Also save each move in a history table, so you can answer *how did we get here?*",
      },
      {
        level: "senior",
        q: "The business adds a new state. What do you check before release?",
        a: "Orders that are **already in progress**, and old code that has never heard of the new state. First release code that can **read** the new state, then code that **writes** it. Check reports and other services too, and decide what happens to an order that gets stuck.",
      },
    ],
    tradeoffs: [
      "Each mode is small and easy to test, but there are more classes.",
      "It's easy to add a mode, but harder to see the whole flow in one place.",
      "For two modes and one method, an `if` is clearer.",
    ],
  },
  refactor: [
    {
      title: "Pull Idle out of the switch",
      narrative: "Every `case \"IDLE\"` branch moves into an `Idle` class with `insertCoin()` and `pressButton()`.",
      insight: "One mode, one class, all its rules side by side.",
      code: "idle-coin",
      add: ["idle"],
      wire: ["machine-idle"],
    },
    {
      title: "HasCoin gets its own class",
      narrative: "The coin-inside rules move into `HasCoin`. Idle and HasCoin hand over to each other with `setState()`.",
      insight: "Transitions are now written where they happen.",
      code: "dispense",
      add: ["hasCoin"],
      wire: ["machine-hasCoin", "idle-hasCoin", "hasCoin-idle"],
    },
    {
      title: "SoldOut too",
      narrative: "The `default` branches become `SoldOut`. HasCoin switches to it when the last can goes.",
      insight: "No more string compares or typos.",
      code: "soldout-coin",
      add: ["soldOut"],
      wire: ["machine-soldOut", "hasCoin-soldOut"],
    },
    {
      title: "Machine just delegates",
      narrative: "Both switches are deleted. Maintenance would be one new class, not an edit to every method.",
      insight: "The machine is closed for changes, open for new modes.",
      code: "delegate-coin",
      cut: ["maintenance", "c-m"],
      add: ["machine", "customer"],
      wire: ["customer-machine"],
    },
  ],
};
