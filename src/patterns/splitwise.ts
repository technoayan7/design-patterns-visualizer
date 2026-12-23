import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const PEOPLE = ["Maya", "Leo", "Zoe"] as const;
const NIGHTS = [1, 2, 3];
const HOTEL = 600;

const money = (n: number) => (n > 0 ? `+₹${n}` : n < 0 ? `-₹${-n}` : "₹0");

/** Splits by shares without losing a rupee: the parts always add up to the amount. */
function parts(amount: number, shares: number[]): number[] {
  const total = shares.reduce((a, b) => a + b, 0);
  let upTo = 0;
  let given = 0;
  return shares.map((share) => {
    upTo += share;
    const part = Math.floor((amount * upTo) / total) - given;
    given += part;
    return part;
  });
}

/** The biggest debt pays the biggest credit, until everyone is at zero. */
function payments(balance: number[]): Array<{ from: string; to: string; amount: number }> {
  const left = [...balance];
  const list = [];
  for (;;) {
    const to = left.indexOf(Math.max(...left));
    const from = left.indexOf(Math.min(...left));
    const amount = Math.min(left[to], -left[from]);
    if (amount === 0) return list;
    left[to] -= amount;
    left[from] += amount;
    list.push({ from: PEOPLE[from], to: PEOPLE[to], amount });
  }
}

function app(s: Scene) {
  s.uml("app", 0, 0, { title: "TripApp", stereotype: "client", icon: "phone", note: "Three friends on a trip", props: [{ key: "people", value: PEOPLE.join(", ") }] });
}

function build(config: PatternConfig): SimStep[] {
  const nights = readString(config, "hotel", ["equal", "nights"], "equal") === "nights";
  const odd = readBool(config, "odd");
  const dinner = odd ? 1000 : 900;
  const dinnerParts = parts(dinner, [1, 1, 1]);
  const hotelParts = parts(HOTEL, nights ? NIGHTS : [1, 1, 1]);
  const after1 = dinnerParts.map((p, i) => (i === 0 ? dinner : 0) - p);
  const after2 = after1.map((b, i) => b + (i === 1 ? HOTEL : 0) - hotelParts[i]);
  const list = payments(after2);
  const s = new Scene();
  const showBalance = (values: number[]) =>
    PEOPLE.forEach((p, i) => {
      s.prop("balances", p, money(values[i]), values[i] > 0 ? "success" : values[i] < 0 ? "danger" : undefined);
      s.mem(p, money(values[i]), values[i] < 0 ? "error" : "new");
    });

  app(s);
  s.uml("trip", 0, 0, {
    title: "Trip",
    stereotype: "class",
    icon: "users",
    props: [{ key: "expenses", value: "none yet" }],
    methods: ["add(expense)", "settle()"],
  });
  s.edge("app-trip", "app", "trip");
  s.step({
    title: "Ask what it must do",
    narrative: "Friends share costs on a trip. Someone pays, everyone owes a part, and at the end they pay each other back. Ask: always **equal parts**? One currency?",
    insight: "Two methods are enough: `add(expense)` and `settle()`. Everything else is a detail inside.",
    code: "trip",
    active: ["app", "trip"],
  });

  s.uml("expense", 0, 0, { title: "Expense", stereotype: "class", icon: "wallet", props: [{ key: "for", value: "dinner" }, { key: "paid by", value: "Maya" }, { key: "amount", value: `₹${dinner}` }] });
  s.edge("trip-expense", "trip", "expense", { variant: "compose" });
  s.prop("trip", "expenses", "1");
  s.step({
    title: `Maya pays ₹${dinner} for dinner`,
    narrative: "An `Expense` is a small note: **who** paid, **how much**, and how to split it. Once written, it never changes.",
    insight: "If it was wrong, add a second note that corrects it. Then everyone can see what happened.",
    code: "expense",
    active: ["app", "trip", "expense"],
    packet: { edge: "app-trip", label: `dinner ₹${dinner}` },
    calls: { trip: "add(expense)" },
  });

  s.uml("rule", 0, 0, { title: "SplitRule", stereotype: "interface", icon: "network", methods: ["shareOf(person)"] });
  s.uml("equal", 0, 0, { title: "EqualParts", stereotype: "class", icon: "users", props: [{ key: "everyone", value: "1 share" }], methods: ["shareOf(person)"] });
  s.edge("expense-rule", "expense", "rule", { variant: "compose", label: "uses" });
  s.edge("equal-rule", "equal", "rule", { variant: "inherit" });
  s.step({
    title: "How is it split? Ask a rule",
    narrative: `A \`SplitRule\` answers one question: how many **shares** does this person have? In \`EqualParts\`, everyone has 1. So each owes ₹${dinnerParts[0]}${odd ? " or so" : ""}.`,
    insight: "This is the **Strategy** pattern again. Parts, percent or nights: each is one tiny class.",
    code: "equal",
    active: ["expense", "rule", "equal"],
    packet: { edge: "expense-rule", label: "shares?" },
    calls: { rule: "shareOf(person)", equal: "shareOf(person)" },
  });

  if (odd) {
    s.prop("expense", "parts", dinnerParts.join(" + "), "accent");
    s.mem("333 × 3", "999, not 1000", "error");
    s.step({
      title: "Where did one rupee go?",
      narrative: "₹1,000 divided by 3 is 333, three times. That's only **999**. So the last person pays one more: **333 + 333 + 334**.",
      insight: "Keep money in **whole** numbers, and make sure the parts always add up. Interviewers love this question.",
      code: "round",
      active: ["trip", "expense"],
    });
    s.free("333 × 3");
  }

  s.uml("balances", 0, 0, { title: "Balances", stereotype: "class", icon: "chart", props: [] });
  s.edge("trip-balances", "trip", "balances", { variant: "compose" });
  showBalance(after1);
  s.step({
    title: "One number for each person",
    narrative: `Maya paid ₹${dinner} and owes ₹${dinnerParts[0]} herself, so she's at **${money(after1[0])}**. Leo is at **${money(after1[1])}**, and Zoe at **${money(after1[2])}**.`,
    insight: "Plus means *you get money back*. Minus means *you owe*. We don't store who owes whom.",
    code: "balance",
    active: ["trip", "balances"],
    packet: { edge: "trip-balances", label: `Maya ${money(after1[0])}`, tone: "success" },
    calls: { trip: "add(expense)" },
  });

  s.prop("expense", "for", "hotel", "accent").prop("expense", "paid by", "Leo", "accent").prop("expense", "amount", `₹${HOTEL}`, "accent");
  if (odd) s.prop("expense", "parts", hotelParts.join(" + "));
  s.prop("trip", "expenses", "2");
  if (nights) {
    s.uml("nights", 0, 0, { title: "ByNights", stereotype: "class", icon: "timer", tone: "success", props: [{ key: "Maya, Leo, Zoe", value: NIGHTS.join(", ") }], methods: ["shareOf(person)"] });
    s.edge("nights-rule", "nights", "rule", { variant: "inherit" });
  }
  s.step({
    title: `Leo pays ₹${HOTEL} for the hotel`,
    narrative: nights
      ? `Maya stayed 1 night, Leo 2 and Zoe 3. The new rule \`ByNights\` gives them 1, 2 and 3 shares. So they owe **₹${hotelParts.join(", ₹")}**.`
      : `Again in equal parts: ₹${hotelParts[0]} each. It's the same code with another note.`,
    insight: nights ? "One new class, and `Trip` didn't change at all." : "Try **By nights** above to split the hotel in another way.",
    code: nights ? "nights" : "second",
    active: nights ? ["expense", "rule", "nights"] : ["app", "trip", "expense"],
    packet: nights ? { edge: "nights-rule", label: NIGHTS.join(", "), tone: "success" } : { edge: "app-trip", label: `hotel ₹${HOTEL}` },
    calls: nights ? { nights: "shareOf(person)" } : { trip: "add(expense)" },
  });

  showBalance(after2);
  s.step({
    title: "The numbers always add up to zero",
    narrative: `Now it's Maya **${money(after2[0])}**, Leo **${money(after2[1])}** and Zoe **${money(after2[2])}**. Together: **zero**.`,
    insight: "What one person gets back, someone else owes. If the sum isn't zero, there is a bug. That's a great test.",
    code: "zero",
    active: ["balances"],
  });

  s.uml("settler", 0, 0, { title: "SettleUp", stereotype: "class", icon: "send", props: [{ key: "payments", value: "none yet" }], methods: ["plan(balances)"] });
  s.edge("trip-settler", "trip", "settler", { variant: "compose" });
  s.prop("settler", "payments", `${list[0].from} → ${list[0].to} ₹${list[0].amount}`, "accent");
  s.step({
    title: "Biggest minus pays biggest plus",
    narrative: `${list[0].from} owes the most, and ${list[0].to} gets the most. So ${list[0].from} sends ${list[0].to} **₹${list[0].amount}**. One of the two is now at zero.`,
    insight: "Each payment brings at least one person to zero. So 3 friends need at most **2** payments.",
    code: "settle",
    active: ["trip", "settler", "balances"],
    packet: { edge: "trip-settler", label: "balances" },
    calls: { trip: "settle()", settler: "plan(balances)" },
  });

  showBalance([0, 0, 0]);
  s.prop("settler", "payments", `${list.length} in total`, "success");
  s.step({
    title: `${list.length} payments, and all is even`,
    narrative: `${list.map((p) => `**${p.from} → ${p.to} ₹${p.amount}**`).join(", then ")}. Everyone is at zero.`,
    insight: "If each expense were paid back alone, it would take **4** payments. Balances first, payments last.",
    code: "done",
    active: ["app", "trip", "settler"],
    packet: { edge: "app-trip", label: `${list.length} payments`, tone: "success", reverse: true },
    calls: { trip: "settle()" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  app(s);
  s.uml("trip", 0, 0, {
    title: "Trip",
    stereotype: "god",
    icon: "users",
    tone: "danger",
    props: [{ key: "stores", value: "a debt per pair", tone: "danger" }],
    methods: ["add(payer, amount, type)"],
  });
  s.edge("app-trip-x", "app", "trip", { variant: "chaos" });
  for (const p of PEOPLE) {
    s.uml(p, 0, 0, { title: p, stereotype: "class", icon: "users", props: [{ key: "owes", value: "nothing" }] });
    s.edge(`trip-${p}-x`, "trip", p, { variant: "chaos" });
  }
  s.step({
    title: "Write down who owes whom",
    narrative: "The first idea: keep a debt for **every pair** of people. Leo owes Maya, Zoe owes Maya, Maya owes Leo, and so on.",
    insight: "3 people make 6 pairs. A group of 20 makes **380**.",
    code: "pairs",
    active: ["trip", ...PEOPLE],
  });
  s.prop("Leo", "owes", "Maya 300", "danger").prop("Zoe", "owes", "Maya 300", "danger");
  s.prop("trip", "if / else", "equal, percent, …", "danger");
  s.step({
    title: "An if for every way to split",
    narrative: "`add()` gets a `type`. Equal parts is one branch, percent is another. Next week someone wants *by nights*.",
    insight: "The code that moves money is edited again and again. Each time, it can break.",
    code: "ifs",
    active: ["app", "trip"],
    packet: { edge: "app-trip-x", label: "add(\"Maya\", 900, \"equal\")", tone: "danger" },
    calls: { trip: "add(payer, amount, type)" },
  });
  s.prop("trip", "total", "999.9999999", "danger");
  s.mem("0.1 + 0.2", "0.30000000000000004", "error");
  s.step({
    title: "Money that melts away",
    narrative: "The amounts are decimal numbers. Computers can't store most of them exactly, so tiny errors **add up**.",
    insight: "Never keep money in a `float` or `double`. Count the smallest coin in whole numbers.",
    code: "float",
    active: ["trip"],
  });
  s.prop("Maya", "owes", "Leo 200", "danger").prop("Zoe", "owes", "Maya 300, Leo 200", "danger");
  s.mem("payments", "4, but 2 are enough", "error");
  s.step({
    title: "Four payments where two are enough",
    narrative: "Leo pays Maya 300, and Maya pays Leo 200. The money goes **back and forth**. Zoe has to pay two people.",
    insight: "Pairs hide the only thing that matters: how much is each person up or down?",
    code: "many",
    active: [...PEOPLE],
  });
  return s.steps;
}

export const splitwise: PatternDefinition = {
  ...lessonInfo("splitwise"),
  intent: "Share costs in a group. The trick is what you store: one number for each person instead of a debt for every pair. After that, paying back takes only a few steps.",
  controls: [
    {
      type: "select",
      key: "hotel",
      label: "Split the hotel",
      options: [
        { value: "equal", label: "In equal parts", icon: "users" },
        { value: "nights", label: "By nights", icon: "timer" },
      ],
    },
    { type: "toggle", key: "odd", label: "Dinner costs ₹1,000", icon: "wallet" },
  ],
  defaultConfig: { hotel: "equal", odd: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/splitwise"),
  anti: { title: "A debt for every pair", build: buildAnti },
  guide: {
    useWhen: [
      "Several people pay for each other, and settle at the end: trips, flats, team lunches.",
      "The rule for splitting changes, but the counting stays the same.",
      "Only the final sum matters, not each single debt on the way.",
    ],
    avoidWhen: [
      "People must pay back one exact debt, such as a loan with a contract. Then keep that debt as it is.",
      "Real money moves between bank accounts. You need far more: see the payment system lesson.",
      "You're asked for many currencies at once. Agree on one currency first, then add the others.",
    ],
    related: [
      { id: "strategy", note: "`SplitRule` is a Strategy with one tiny method." },
      { id: "solid", note: "A new way to split is a new class; the code that counts stays closed." },
      { id: "command", note: "Each expense is a note that is kept, so you can list it or correct it later." },
      { id: "paymentSystem", note: "The big version: real money, and a ledger that must also add up to zero." },
    ],
  },
  interview: {
    pitch:
      "I keep **one number for each person**: plus means they get money back, minus means they owe. An `Expense` has a payer, an amount and a `SplitRule`, which says how many shares each person has. Adding one gives the payer a plus and everyone else a minus, so the sum is always **zero**. To settle, the biggest minus pays the biggest plus, again and again. A group of N people needs at most N − 1 payments.",
    followUps: [
      {
        level: "beginner",
        q: "Why not store who owes whom?",
        a: "It grows fast: 20 people have 380 pairs. It also hides the answer. If Leo owes Maya 300 and Maya owes Leo 200, all that matters is that Leo is 100 down.",
      },
      {
        level: "beginner",
        q: "How do you store money?",
        a: "As **whole numbers** of the smallest coin, such as paise or cents. A `double` can't hold 0.1 exactly, so sums end up slightly wrong. Many languages also have a decimal type made for money.",
      },
      {
        level: "beginner",
        q: "₹100 for three people. Who pays the extra rupee?",
        a: "Two pay 33 and one pays 34. Which one is a small choice; I'd make it the **last person in the list**, so the result is always the same. What matters is that the parts add up to 100.",
      },
      {
        level: "experienced",
        q: "How would you add \"Leo pays exactly 120\"?",
        a: "It's only another rule. Shares can be anything that adds up, so I use the **amounts themselves** as shares: 120 for Leo and the rest for the others. I'd check first that they add up to the bill.",
      },
      {
        level: "experienced",
        q: "Does your way always give the fewest payments?",
        a: "Not always. It gives at most N − 1, which is good. The true minimum means finding small groups that add up to zero among themselves, and that gets very slow for big groups. I'd say this aloud, and then keep the simple way.",
      },
      {
        level: "experienced",
        q: "Someone edits an old expense. What happens?",
        a: "I undo the old one and add the new one. The expenses are the **truth**, and the balances can always be worked out again from them. That's also how I'd check that a balance is right.",
      },
      {
        level: "senior",
        q: "Two friends add an expense at the same moment. What can go wrong?",
        a: "If both read the balance, change it and write it back, one change is lost. In a database I'd save the expense and change the balances in **one transaction**, with `balance = balance + 300` and not with a value I read before.",
      },
      {
        level: "senior",
        q: "A phone has no signal and sends the same expense twice. What then?",
        a: "The phone gives each expense an **id** before it sends it. The server saves an id only once, so the second copy does nothing. The same id helps when several phones add expenses without a connection.",
      },
    ],
    tradeoffs: [
      "Balances make it quick to settle, but nobody sees *why* they owe. Keep the expenses too.",
      "Few payments are easy to do, but Zoe may have to pay someone she never had dinner with. Some groups prefer to keep it direct.",
      "Saved balances are fast to read. Working them out each time can't be wrong. Many systems do both and compare.",
    ],
  },
  refactor: [
    {
      title: "Make each expense a note",
      narrative: "`add(payer, amount, type)` becomes an `Expense` object that is kept.",
      insight: "Now you can show a list, and work everything out again from it.",
      code: "expense",
      cut: ["app-trip-x"],
      add: ["trip", "expense"],
      wire: ["app-trip", "trip-expense"],
    },
    {
      title: "Turn the ifs into rules",
      narrative: "Each way to split becomes a small class with `shareOf(person)`.",
      insight: "Rounding is done in **one** place, for every rule.",
      code: "split",
      add: ["rule", "equal"],
      wire: ["expense-rule", "equal-rule"],
    },
    {
      title: "One number for each person",
      narrative: "The debts between pairs are cut. `Balances` holds a single plus or minus for each friend.",
      insight: "From 6 pairs to 3 numbers. With 20 people: from 380 to 20.",
      code: "balance",
      cut: ["Maya", "Leo", "Zoe"],
      add: ["balances"],
      wire: ["trip-balances"],
    },
    {
      title: "Settle at the end",
      narrative: "`SettleUp` looks only at the balances. The biggest minus pays the biggest plus.",
      insight: "Two payments instead of four.",
      code: "settle",
      add: ["settler"],
      wire: ["trip-settler"],
    },
  ],
};
