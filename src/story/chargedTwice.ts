/** The places a message can be. */
export type Spot = "phone" | "service" | "bank";

/** One message on its way, and what we say about it. */
export interface Beat {
  text: string;
  /** What the message says, in a few words. */
  label: string;
  from: Spot;
  to: Spot;
  tone: "ask" | "ok" | "bad";
  /** It never arrives. */
  lost?: boolean;
  /** Rupees the bank has taken once the message has arrived. */
  taken: number;
}

export const PRICE = 2000;
export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

/** Asha pays once, the answer gets lost, and the phone asks again. `fixed`: the service remembers payment numbers. */
export function beatsOf(fixed: boolean): Beat[] {
  return [
    { text: "Asha taps Pay. The phone sends payment 7.", label: "Payment 7", from: "phone", to: "service", tone: "ask", taken: 0 },
    { text: `The service asks the bank, and the bank takes ${rupees(PRICE)}.`, label: `Take ${rupees(PRICE)}`, from: "service", to: "bank", tone: "ask", taken: PRICE },
    { text: "The bank says: paid.", label: "Paid", from: "bank", to: "service", tone: "ok", taken: PRICE },
    { text: "The answer gets lost on its way to the phone.", label: "Paid", from: "service", to: "phone", tone: "bad", lost: true, taken: PRICE },
    { text: "The phone heard nothing, so it sends payment 7 again.", label: "Payment 7", from: "phone", to: "service", tone: "ask", taken: PRICE },
    fixed
      ? { text: "The service knows payment 7. It sends the first answer again.", label: "Paid", from: "service", to: "phone", tone: "ok", taken: PRICE }
      : { text: `The service asks the bank again. The bank takes another ${rupees(PRICE)}.`, label: `Take ${rupees(PRICE)}`, from: "service", to: "bank", tone: "bad", taken: 2 * PRICE },
  ];
}

export interface Choice<T extends string = string> {
  id: T;
  label: string;
  right?: boolean;
  /** What we say after it is picked. */
  reply: string;
}

export const GUESSES: Choice[] = [
  { id: "once", label: rupees(PRICE), reply: `Many people think so. But the bank took ${rupees(2 * PRICE)}.` },
  { id: "twice", label: rupees(2 * PRICE), right: true, reply: `You were right: the bank took ${rupees(2 * PRICE)}.` },
];

export const SUSPECTS: Choice<Spot>[] = [
  { id: "phone", label: "The phone", reply: "The phone did the right thing. It got no answer, so it asked again." },
  { id: "service", label: "The payment service", right: true, reply: "Yes. Both messages came through here, and nobody checked." },
  { id: "bank", label: "The bank", reply: "The bank did what it was told. It was asked for the money two times." },
];

export const FIXES: Choice[] = [
  { id: "once", label: "Let the phone ask only once", reply: "Then a lost answer leaves Asha guessing: did the payment work or not?" },
  { id: "remember", label: "Remember every payment number", right: true, reply: "Yes. If the number comes again, the service sends the first answer and takes no money." },
  { id: "refund", label: "Give the money back later", reply: "The money is still gone for some days, and somebody has to notice the mistake." },
];

/** The service in a few lines. `added` lines are the fix. */
export const CODE: Array<{ line: string; added?: boolean }> = [
  { line: "def pay(number, amount):" },
  { line: "    if number in answers:", added: true },
  { line: "        return answers[number]", added: true },
  { line: "    answer = bank.take(amount)" },
  { line: "    answers[number] = answer", added: true },
  { line: "    return answer" },
];

export const GOOD_ANSWER =
  "The network can lose an answer. Then the phone sends the same payment again, and without a check we charge twice. So the phone gives every payment its own number, and sends the same number every time it asks. The service saves the answer under that number. If the number comes back, it sends the saved answer and takes no money. This number is called an **idempotency key**.";

export const GOOD_POINTS = ["Why the same payment arrives twice", "Who makes the number, and when", "What the service does with a number it knows"];

/** The question that comes back on later days. It belongs to the lesson's interview card. */
export const LATER = { lesson: "idempotency", level: "beginner", question: "Why would the same payment arrive twice?" } as const;
