import type { PatternDefinition } from "../../patterns/types";
import { CATEGORY_META } from "../../lib/theme";
import { INTERVIEW_STEPS, type InterviewStep } from "../roadmap/content";

export interface MockPart extends InterviewStep {
  /** What to say or draw in this part. */
  todo: string[];
}

const SYSTEM_TODO: string[][] = [
  ["Who uses it, and how many people?", "Which two or three things must it do?", "How fast must it be, and what may never go wrong?", "What can wait until later?"],
  ["Requests per second, on a normal day and at the busiest time", "New data per year", "More reads or more writes?"],
  ["Follow one request, from the user to the data and back", "Say in one sentence what each box does", "Name the two or three main API calls", "Stop at about 8 boxes"],
  ["Pick the hardest part yourself, and say why it's hard", "Show what breaks first, and fix it", "Then answer the interviewer:"],
  ["What did you give up with this design?", "What breaks if ten times more people come?", "What would you do with one week, and what with one year?"],
  ["Sum up the design in one minute", "Say what you would do next", "Ask your own question"],
];

/** Object design questions use the same 45 minutes, but talk about classes. */
const OBJECT_PARTS: Array<Partial<InterviewStep> & Pick<MockPart, "todo">> = [
  { text: "What must it do? How big is it? What may change later?", todo: ["Which things must work today?", "How many: floors, players, people?", "Which rule will probably change?", "What can wait until later?"] },
  { title: "Classes", text: "Tell the story in plain words. The nouns are your classes.", todo: ["Write down the nouns", "Give each class one job", "Drop a class that has nothing to do"] },
  { text: "The classes, and who knows whom.", todo: ["Draw each class with its main methods", "Draw who uses whom", "Walk through one example, from start to end"] },
  { text: "Write the code of the hardest method. Show what breaks, and fix it.", todo: ["Write the hardest method in real code", "What if two people do it at the same moment?", "Then answer the interviewer:"] },
  { todo: ["What did you give up with this design?", "Which change would be hard now?", "Where did you use a pattern, and was it worth it?"] },
  { todo: ["Sum up the design in one minute", "Say what you would add next", "Ask your own question"] },
];

export const isObjectDesign = (lesson: Pick<PatternDefinition, "category">) => CATEGORY_META[lesson.category].track === "lld";

export const partsFor = (lesson: Pick<PatternDefinition, "category">): MockPart[] =>
  INTERVIEW_STEPS.map((step, i) => (isObjectDesign(lesson) ? { ...step, ...OBJECT_PARTS[i] } : { ...step, todo: SYSTEM_TODO[i] }));

/** The names of the boxes in the finished design, without the people who use it. "Spot 1" and "Spot 2" are one class. */
export function boxNames(lesson: PatternDefinition): string[] {
  const nodes = lesson.build(lesson.defaultConfig).at(-1)?.nodes ?? [];
  const name = (title: string) => (isObjectDesign(lesson) ? title.replace(/ (\d+|[A-Z])$/, "") : title);
  return [...new Set(nodes.flatMap(({ data }) => (data.kind === "infra" || (data.kind === "uml" && data.stereotype !== "client") ? [name(data.title)] : [])))];
}
