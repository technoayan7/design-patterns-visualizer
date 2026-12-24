import { Flag, Hammer, HelpCircle, LineChart, Megaphone, MessagesSquare, PackageCheck, PencilRuler, Play, Ruler, Scale, Server, ShieldCheck, Shapes, ShieldOff, Zap, Code2, ClipboardList, type LucideIcon } from "lucide-react";
import type { PatternId } from "../../patterns/types";

export interface Stage {
  title: string;
  icon: LucideIcon;
  color: string;
  /** What the team does in this stage. */
  what: string;
  example: string;
  lessons: PatternId[];
}

/** How software gets made. After the last stage it starts again. */
export const CYCLE: Stage[] = [
  {
    title: "Plan",
    icon: ClipboardList,
    color: "#0ea5e9",
    what: "Agree on what to build, who it is for, and how many people will use it.",
    example: "Short links for 100 million clicks a day. Links must never break.",
    lessons: ["urlShortener", "capTheorem"],
  },
  {
    title: "Design",
    icon: PencilRuler,
    color: "#8b5cf6",
    what: "Draw the parts before you write code: who talks to whom, and where the data lives.",
    example: "One service, one database, and a cache in front of it.",
    lessons: ["sqlVsNoSql", "microservices", "cacheAside"],
  },
  {
    title: "Build",
    icon: Hammer,
    color: "#ec4899",
    what: "Write small classes with one job each, so the next change is easy.",
    example: "A new way to pay is a new class, not a longer if / else.",
    lessons: ["solid", "strategy", "parkingLot", "observer"],
  },
  {
    title: "Test",
    icon: ShieldCheck,
    color: "#f97316",
    what: "Check every part alone, then all together. Break things on purpose.",
    example: "Press Pay twice. Lose the reply. Is the card charged once?",
    lessons: ["idempotency", "retry", "transactions"],
  },
  {
    title: "Release",
    icon: PackageCheck,
    color: "#eab308",
    what: "Pack the app into an image, and replace the old version bit by bit.",
    example: "One server gets the new version first. If it fails, go back.",
    lessons: ["dockerLayers", "cicd", "rollingUpdate", "canary"],
  },
  {
    title: "Run",
    icon: Server,
    color: "#10b981",
    what: "Keep it working while more people arrive and machines die.",
    example: "Traffic doubles at 8 pm. More copies start by themselves.",
    lessons: ["loadBalancer", "k8sBasics", "hpa", "selfHealing"],
  },
  {
    title: "Watch",
    icon: LineChart,
    color: "#14b8a6",
    what: "Look at numbers, logs and user feedback. What you learn becomes the next plan.",
    example: "Checkout got slower on Friday. That is next week's first task.",
    lessons: ["monitoring", "prometheus", "grafana"],
  },
];

export interface FlowStep {
  title: string;
  icon: LucideIcon;
  color: string;
  text: string;
  /** Small label, such as how long it takes. */
  tag?: string;
}

export const STUDY_STEPS: FlowStep[] = [
  { title: "Watch it", icon: Play, color: "#0ea5e9", text: "Play the animation once, start to end." },
  { title: "Break it", icon: Zap, color: "#f97316", text: "Use the Try it switches. See what changes." },
  { title: "Remove it", icon: ShieldOff, color: "#f43f5e", text: "See the same story without the idea. That is why it exists." },
  { title: "Read the code", icon: Code2, color: "#8b5cf6", text: "Follow the marked line, step by step." },
  { title: "Say it out loud", icon: Megaphone, color: "#10b981", text: "Answer the interview questions in your own words." },
];

export interface InterviewStep extends FlowStep {
  minutes: number;
}

const interviewSteps: InterviewStep[] = [
  { title: "Ask", icon: HelpCircle, color: "#0ea5e9", minutes: 5, text: "Who uses it? What must it do? What can wait?" },
  { title: "Estimate", icon: Ruler, color: "#14b8a6", minutes: 5, text: "Users, requests per second, and data per year. Round numbers are fine." },
  { title: "Draw", icon: Shapes, color: "#8b5cf6", minutes: 10, text: "The simplest design that works, from the user to the database." },
  { title: "Go deeper", icon: MessagesSquare, color: "#ec4899", minutes: 15, text: "Pick the hardest part. Show what breaks, and fix it." },
  { title: "Weigh it", icon: Scale, color: "#f97316", minutes: 5, text: "Say what you gave up, and what you would do instead." },
  { title: "Wrap up", icon: Flag, color: "#10b981", minutes: 5, text: "Sum it up in one minute, then ask your own questions." },
];
export const INTERVIEW_STEPS = interviewSteps.map((s) => ({ ...s, tag: `${s.minutes} min` }));

/** One colour per chapter; long paths start over. */
export const CHAPTER_COLORS = ["#0ea5e9", "#10b981", "#f97316", "#ec4899", "#8b5cf6", "#eab308", "#14b8a6", "#d946ef", "#84cc16", "#3b82f6", "#22d3ee"];
export const chapterColor = (i: number) => CHAPTER_COLORS[i % CHAPTER_COLORS.length];

