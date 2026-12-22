import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const EXPRS = ["a", "b", "c"] as const;
type ExprId = (typeof EXPRS)[number];

type NodeId = "add" | "mul" | "n2" | "n3" | "n4";

interface Tree {
  text: string;
  shape: string;
  root: NodeId;
  /** children of each operator, left then right */
  kids: Partial<Record<NodeId, [NodeId, NodeId]>>;
  /** the expression the anti-pattern's left-to-right loop gets */
  naive: string;
}

const TREES: Record<ExprId, Tree> = {
  a: { text: "2 + 3 * 4", shape: "Add(2, Multiply(3, 4))", root: "add", kids: { add: ["n2", "mul"], mul: ["n3", "n4"] }, naive: "20 (should be 14)" },
  b: { text: "(2 + 3) * 4", shape: "Multiply(Add(2, 3), 4)", root: "mul", kids: { mul: ["add", "n4"], add: ["n2", "n3"] }, naive: "can't read the brackets" },
  c: { text: "2 * 3 + 4", shape: "Add(Multiply(2, 3), 4)", root: "add", kids: { add: ["mul", "n4"], mul: ["n2", "n3"] }, naive: "10 (right, by luck)" },
};

const VALUE: Record<"n2" | "n3" | "n4", number> = { n2: 2, n3: 3, n4: 4 };
const isNumber = (id: NodeId): id is "n2" | "n3" | "n4" => id.startsWith("n");
const OP = { add: { title: "Add", sign: "+", tag: "add" }, mul: { title: "Multiply", sign: "×", tag: "multiply" } } as const;

function evaluate(tree: Tree, id: NodeId): number {
  if (isNumber(id)) return VALUE[id];
  const [l, r] = tree.kids[id] ?? ["n2", "n2"];
  return id === "add" ? evaluate(tree, l) + evaluate(tree, r) : evaluate(tree, l) * evaluate(tree, r);
}

function build(config: PatternConfig): SimStep[] {
  const which = readString(config, "expr", EXPRS, "a");
  const tree = TREES[which];
  const result = evaluate(tree, tree.root);
  const s = new Scene();

  s.uml("student", 0, 0, { title: "Student", stereotype: "client", icon: "message", props: [{ key: "sum", value: tree.text }], methods: ["solve()"] });
  for (const id of ["add", "mul"] as const) {
    s.uml(id, 0, 0, { title: OP[id].title, stereotype: "class", icon: "layers", note: `implements Expression · ${OP[id].sign}`, props: [{ key: "result", value: "?" }], methods: ["evaluate()"] });
  }
  for (const id of ["n2", "n3", "n4"] as const) {
    s.uml(id, 0, 0, { title: "Number", stereotype: "class", icon: "box", note: "implements Expression", props: [{ key: "value", value: String(VALUE[id]) }], methods: ["evaluate()"] });
  }
  s.edge(`student-${tree.root}`, "student", tree.root, { label: "evaluate()" });
  for (const [parent, pair] of Object.entries(tree.kids) as Array<[NodeId, [NodeId, NodeId]]>) {
    s.edge(`${parent}-${pair[0]}`, parent, pair[0], { label: "left" });
    s.edge(`${parent}-${pair[1]}`, parent, pair[1], { label: "right" });
  }
  s.mem("sum", `"${tree.text}"`, "value").mem("tree", tree.shape, "new");
  s.step({
    title: `Build the tree for ${tree.text}`,
    narrative: `We write the sum as a tree of small objects: **${tree.shape}**. Brackets and "× before +" are already decided by the tree's shape.`,
    insight: "Each kind of piece (number, add, multiply) is its own tiny class.",
    code: `tree-${which}`,
    active: ["add", "mul", "n2", "n3", "n4"],
  });

  s.step({
    title: "The student asks the top of the tree",
    narrative: `The student calls \`evaluate()\` on the top node, **${OP[tree.root as "add" | "mul"].title}**. That's the only call they make.`,
    insight: "The whole sum answers through one method on one object.",
    code: `run-${which}`,
    active: ["student", tree.root],
    packet: { edge: `student-${tree.root}`, label: "evaluate()" },
    calls: { student: "solve()", [tree.root]: "evaluate()" },
  });

  const parentOf = (child: NodeId): NodeId | undefined =>
    (Object.entries(tree.kids) as Array<[NodeId, [NodeId, NodeId]]>).find(([, pair]) => pair.includes(child))?.[0];

  const walk = (id: NodeId): number => {
    const parent = parentOf(id) ?? tree.root;
    if (isNumber(id)) {
      s.prop(id, "result", VALUE[id], "success");
      s.mem(`Number(${VALUE[id]})`, VALUE[id], "value");
      s.step({
        title: `Number ${VALUE[id]} just answers ${VALUE[id]}`,
        narrative: `A \`Number\` is the simplest piece: its \`evaluate()\` returns its own value, **${VALUE[id]}**, back to \`${OP[parent as "add" | "mul"].title}\`.`,
        insight: "Leaves end the recursion — no more asking.",
        code: "number",
        active: [parent, id],
        packet: { edge: `${parent}-${id}`, label: String(VALUE[id]), tone: "success", reverse: true },
        calls: { [id]: "evaluate()" },
      });
      return VALUE[id];
    }
    const [l, r] = tree.kids[id] ?? ["n2", "n2"];
    const left = walk(l);
    const right = walk(r);
    const value = id === "add" ? left + right : left * right;
    s.prop(id, "result", `${left} ${OP[id].sign} ${right} = ${value}`, "success");
    s.mem(OP[id].title, value, "value");
    const up = id === tree.root ? `student-${id}` : `${parent}-${id}`;
    s.step({
      title: `${OP[id].title} combines: ${left} ${OP[id].sign} ${right} = ${value}`,
      narrative: `\`${OP[id].title}\` asked its left and right children, got **${left}** and **${right}**, and ${id === "add" ? "adds" : "multiplies"} them. It hands **${value}** up${id === tree.root ? " to the student" : ""}.`,
      insight: "Each operator only knows its own rule — the tree does the rest.",
      code: OP[id].tag,
      active: [id, l, r],
      packet: { edge: up, label: String(value), tone: "success", reverse: true },
      calls: { [id]: "evaluate()" },
    });
    return value;
  };
  walk(tree.root);

  s.prop("student", "answer", result, "success");
  s.mem("answer", result, "new");
  s.step({
    title: `${tree.text} = ${result}`,
    narrative: `The student prints **${result}**. Pick another sum above — same classes, different tree shape, different answer.`,
    insight: "To support subtraction you add one `Subtract` class; nothing else changes.",
    code: `run-${which}`,
    active: ["student"],
    calls: { student: "solve()" },
  });
  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const which = readString(config, "expr", EXPRS, "a");
  const tree = TREES[which];
  const s = new Scene();
  s.uml("student", 0, 0, { title: "Student", stereotype: "client", icon: "message", props: [{ key: "sum", value: tree.text }], methods: ["solve()"] });
  s.uml("calc", 0, 0, {
    title: "Calculator",
    stereotype: "god",
    icon: "server",
    tone: "danger",
    note: "one loop, left to right",
    props: [{ key: "total", value: "0" }, { key: "knows", value: "+ and * only", tone: "warning" }],
    methods: ["calc()"],
  });
  s.edge("hand", "student", "calc", { variant: "chaos", label: "calc(text)" });
  s.mem("calc", "one method for every sum", "error");
  s.step({
    title: "One loop reads the sum left to right",
    narrative: "`calc()` splits the text into pieces and walks them in order, with an `if` for `+` and an `if` for `*`.",
    insight: "Looks short — but the rules of maths are not in it.",
    code: "loop",
    active: ["calc"],
  });
  s.prop("calc", "total", "10", "success");
  s.step({
    title: "2 * 3 + 4 works",
    narrative: "2 × 3 = 6, then 6 + 4 = **10**. Correct — because × happened to come first.",
    insight: "Working on one example proves very little.",
    code: "ok",
    active: ["student", "calc"],
    packet: { edge: "hand", label: "2 * 3 + 4", tone: "danger" },
    calls: { calc: "calc()" },
  });
  s.step({
    title: "A branch for +",
    narrative: "When it sees `+` it adds the next number to the running total. No idea what comes after.",
    insight: "The order of work is just the order of the text.",
    code: "plus",
    active: ["calc"],
    calls: { calc: "calc()" },
  });
  s.step({
    title: "A branch for *",
    narrative: "When it sees `*` it multiplies the running total. Every new operator means another `if` in the same loop.",
    insight: "Rules pile up inside one method.",
    code: "times",
    active: ["calc"],
    calls: { calc: "calc()" },
  });
  s.prop("calc", "total", tree.naive, "danger");
  s.mem("result", `${tree.text} → ${tree.naive}`, "error");
  s.step({
    title: `${tree.text} breaks it`,
    narrative:
      which === "b"
        ? "The text starts with `(2` — the loop can't read it, and supporting brackets means rewriting the whole method."
        : which === "c"
          ? "This sum happens to work, but `2 + 3 * 4` gives **20** instead of **14**: the loop adds before it multiplies."
          : "The loop does 2 + 3 = 5, then 5 × 4 = **20**. The right answer is **14** — multiply comes first.",
    insight: "A tree of `Number`, `Add` and `Multiply` objects gets precedence and brackets right by its shape.",
    code: "broken",
    active: ["student", "calc"],
    packet: { edge: "hand", label: tree.naive, tone: "danger", reverse: true },
  });
  return s.steps;
}

export const interpreter: PatternDefinition = {
  id: "interpreter",
  name: "Interpreter",
  category: "behavioral",
  tagline: "A tiny calculator: 2 + 3 * 4 as a tree that evaluates itself",
  intent: "Turn each piece of a small language (a number, a plus, a times) into its own class, build a tree from them, and let every piece evaluate itself.",
  defaultConfig: { expr: "a" },
  controls: [
    {
      type: "select",
      key: "expr",
      label: "Sum",
      options: [
        { value: "a", label: "2 + 3 * 4", icon: "code" },
        { value: "b", label: "(2 + 3) * 4", icon: "code" },
        { value: "c", label: "2 * 3 + 4", icon: "code" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 50], [35, 50], [60, 25], [60, 75], [88, 60], [88, 88]],
    edges: [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5]],
  },
  snippets: () => import("./snippets/interpreter"),
  anti: {
    title: "One left-to-right loop",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "You have a small, simple language: calculator sums, search filters like `price < 500 AND in stock`, or game rules.",
      "The same kinds of pieces get combined in many ways, and each piece has a clear meaning.",
      "You want to add a new operation (say `Subtract`) by adding one class.",
    ],
    avoidWhen: [
      "The language is big (a real programming language) — use a parser tool instead.",
      "Speed matters a lot — walking a tree of objects is slower than a compiled approach.",
      "There's only one fixed formula — just write it as normal code.",
    ],
    related: [
      { id: "composite", note: "The expression tree *is* a Composite: `Add` holds two children, `Number` is a leaf." },
      { id: "visitor", note: "Use Visitor to add new things to do with the tree (print it, simplify it) without changing the node classes." },
      { id: "iterator", note: "An iterator can walk the tree's nodes one by one." },
    ],
  },
  interview: {
    pitch:
      "Interpreter gives each piece of a **small language** its own class. For the sum `2 × 3 + 4`, there's a `Number`, a `Multiply` and an `Add`. You join them into a **tree**, and each piece knows how to `evaluate()` itself. The shape of the tree decides what happens first, so `×` before `+` comes out right.",
    followUps: [
      {
        level: "beginner",
        q: "Why does the simple left-to-right loop get sums wrong?",
        a: "It adds as soon as it sees `+`. For `4 + 2 × 3` it does 4 + 2 = 6, then 6 × 3 = 18. The right answer is 10. In the tree, `Multiply` sits **under** `Add`, so it's worked out first.",
      },
      {
        level: "beginner",
        q: "What does `evaluate()` do in each class?",
        a: "A `Number` returns its own value. An `Add` asks its left side and its right side for their values and adds them. Each class has only a line or two of logic.",
      },
      {
        level: "experienced",
        q: "Where does the tree come from?",
        a: "From a **parser**. It reads the text, splits it into small parts (tokens) and builds the tree. The pattern itself doesn't cover parsing. For a tiny language you can write a parser by hand. For more, use a parser tool.",
      },
      {
        level: "experienced",
        q: "Where might you use this at work?",
        a: "Search filters such as `price < 500 AND in stock`, discount rules, or alert rules. The business wants to change rules often, and you don't want a release each time. Each rule becomes a small tree that you can store and run.",
      },
      {
        level: "senior",
        q: "Users write their own rules. What could go wrong?",
        a: "Never pass their text to `eval()`, because it can run any code. Your own small language is safer, since it can only do what you allow. Also set **limits**: how deep the tree may be, how many steps it may run, and how long. One bad rule must not stop the server.",
      },
      {
        level: "senior",
        q: "Rules run a million times a second and it's too slow. What next?",
        a: "Parse each rule **once** and keep the tree. Simplify parts that never change, so `2 × 3` becomes `6`. Then test the cheapest checks first. If that isn't enough, **compile** the tree into code or use an existing engine. Measure before each step.",
      },
    ],
    tradeoffs: [
      "Adding an operation is one new class, but a big language would need far too many classes.",
      "A tree is easy to understand and test, but slower than compiled code.",
      "Your own language needs documents, good error messages and support. A few settings may be enough.",
    ],
  },
  refactor: [
    {
      title: "Numbers become `Number` objects",
      narrative: "Instead of parsing text in a loop, each number becomes a `Number` object whose `evaluate()` returns itself.",
      insight: "The smallest pieces of the language get their own class.",
      code: "number",
      add: ["n2", "n3", "n4"],
    },
    {
      title: "`*` becomes a `Multiply` node",
      narrative: "The `if (*)` branch moves into a `Multiply` class that evaluates its left and right children and multiplies them.",
      insight: "One operator, one class, one rule.",
      code: "multiply",
      add: ["mul"],
      wire: ["mul-n3", "mul-n4"],
    },
    {
      title: "`+` becomes an `Add` node",
      narrative: "The `if (+)` branch becomes `Add`. Placing `Multiply` *under* `Add` is what makes × happen first.",
      insight: "Precedence now comes from the tree's shape, not the reading order.",
      code: "add",
      add: ["add"],
      wire: ["add-n2", "add-mul"],
    },
    {
      title: "The loop is gone",
      narrative: "`Calculator.calc()` is deleted. The student builds the tree and calls `evaluate()` on its top.",
      insight: "Supporting brackets or a new operator no longer means rewriting a loop.",
      code: "tree-a",
      cut: ["calc"],
      add: ["student"],
      wire: ["student-add"],
    },
  ],
};
