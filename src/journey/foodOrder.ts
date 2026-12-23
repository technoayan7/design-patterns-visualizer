import type { PatternId } from "../patterns/types";

/** The parts an order goes through. */
export const STOPS = ["phone", "gate", "service", "db", "queue", "kitchen", "live"] as const;
export type Stop = (typeof STOPS)[number];

export type EdgeId = "phone-gate" | "gate-service" | "service-db" | "service-queue" | "queue-kitchen" | "kitchen-live" | "live-phone";
export type ChapterId = "tap" | "gate" | "service" | "save" | "note" | "answer" | "dark" | "cook" | "news" | "end";

export interface Chapter {
  id: ChapterId;
  title: string;
  text: string;
  /** Where to learn the idea behind it. */
  lesson?: PatternId;
  seconds: number;
}

const START: Chapter[] = [
  { id: "tap", title: "You tap Order", text: "One tap on your phone. But how does the kitchen hear about it? Follow the light.", seconds: 6.5 },
  { id: "gate", title: "The front door checks you", text: "The gateway asks who you are. It lets your order in, and stops anyone who sends far too many.", lesson: "apiGateway", seconds: 8 },
  { id: "service", title: "The free worker gets it", text: "Three copies of the same program take orders. Yours goes to the one with the least work.", lesson: "loadBalancer", seconds: 7.5 },
  { id: "save", title: "First, write it down", text: "The order is saved before anything else. If a computer crashes now, your order is still there.", lesson: "transactions", seconds: 7 },
  { id: "note", title: "Leave a note for the kitchen", text: "The order goes into a queue, like a ticket on a rail. Nobody has to stand and wait for the cook.", lesson: "pubSub", seconds: 7.5 },
  { id: "answer", title: "You already have an answer", text: "Your phone says “Order received”, but nobody is cooking yet. That is why it feels so fast.", seconds: 7 },
];
const DARK: Chapter = { id: "dark", title: "The kitchen goes dark", text: "The power is out. New orders still come in, and their tickets wait safely in the queue.", lesson: "pubSub", seconds: 9.5 };
const COOK: Chapter = { id: "cook", title: "The kitchen takes the ticket", text: "The kitchen takes the next ticket when it is ready. On a busy night, tickets just wait in line.", seconds: 9 };
const NEWS: Chapter = { id: "news", title: "The news finds you", text: "The line to your phone stays open. The kitchen’s news comes to you, so your phone never has to ask.", lesson: "realtime", seconds: 9 };
const END: Chapter = { id: "end", title: "One tap, seven parts", text: "That was the whole journey. Now switch the kitchen off. Will your order get lost?", seconds: 10 };

/** The journey, in order. `off`: the kitchen has no power when your ticket arrives. */
export const chaptersOf = (off: boolean): Chapter[] =>
  off
    ? [
        ...START,
        DARK,
        { ...COOK, title: "The lights come back", text: "The kitchen takes the tickets one by one, starting with yours. Nobody has to order again." },
        NEWS,
        { ...END, title: "Nothing got lost", text: "The kitchen was off, but your order was saved and your ticket waited. That is what a queue is for.", lesson: "pubSub" },
      ]
    : [...START, COOK, NEWS, END];

/** One journey on a clock. Everything on screen follows from the time alone, so you can drag through it both ways. */
export interface Clock {
  chapters: Chapter[];
  total: number;
  startOf: (id: ChapterId) => number;
  /** The chapter that is on at this time. */
  indexAt: (t: number) => number;
}

export function clockOf(off: boolean): Clock {
  const chapters = chaptersOf(off);
  let total = 0;
  const starts = chapters.map((c) => (total += c.seconds) - c.seconds);
  return {
    chapters,
    total,
    // A chapter that this journey doesn't have never begins.
    startOf: (id) => starts[chapters.findIndex((c) => c.id === id)] ?? Infinity,
    indexAt: (t) => Math.max(0, starts.findLastIndex((s) => s <= t)),
  };
}

/** A light on its way along one line, between two moments of a chapter. */
export interface Leg {
  edge: EdgeId;
  in: ChapterId;
  from: number;
  to: number;
  /** Which part of the line, 0 to 1. Backwards when the first number is larger. */
  part?: [number, number];
  /** It waits where it arrives, until the next leg. */
  stays?: boolean;
}

/** When the pizza on the screen has become a light. */
export const BORN = 4.6;

export const ORDER: Leg[] = [
  { edge: "phone-gate", in: "gate", from: 0, to: 1.9, stays: true },
  { edge: "gate-service", in: "service", from: 0, to: 1.5, part: [0, 0.6], stays: true },
  { edge: "gate-service", in: "service", from: 3.1, to: 3.9, part: [0.6, 1] },
  { edge: "service-db", in: "save", from: 0, to: 1.6 },
  { edge: "service-db", in: "note", from: 0, to: 1.1, part: [1, 0], stays: true },
  { edge: "service-queue", in: "note", from: 1.1, to: 2.7 },
  { edge: "queue-kitchen", in: "cook", from: 2.1, to: 3.6 },
];
export const REPLY: Leg[] = [
  { edge: "gate-service", in: "answer", from: 0.3, to: 1.5, part: [1, 0], stays: true },
  { edge: "phone-gate", in: "answer", from: 1.5, to: 2.8, part: [1, 0] },
];
export const NEWS_LEGS: Leg[] = [
  { edge: "kitchen-live", in: "news", from: 0.2, to: 2 },
  { edge: "live-phone", in: "news", from: 2.9, to: 4.8 },
];

export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
/** Slow, fast, slow. */
export const ease = (p: number) => {
  const t = clamp(p);
  return t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
};

/** Where on which line the light is, or `null` when there is no light to see. */
export function lightAt(legs: Leg[], clock: Clock, t: number): { edge: EdgeId; at: number } | null {
  const leg = legs.findLast((l) => clock.startOf(l.in) + l.from <= t);
  if (!leg) return null;
  const p = (t - clock.startOf(leg.in) - leg.from) / (leg.to - leg.from);
  if (p >= 1 && !leg.stays) return null;
  const [a, b] = leg.part ?? [0, 1];
  return { edge: leg.edge, at: a + (b - a) * ease(p) };
}

/** How much of a line has been lit so far, 0 to 1. */
export function litAt(edge: EdgeId, clock: Clock, t: number): number {
  const parts = [...ORDER, ...NEWS_LEGS].filter((l) => l.edge === edge && clock.startOf(l.in) + l.from <= t);
  return Math.max(0, ...parts.map((l) => {
    const [a, b] = l.part ?? [0, 1];
    return a > b ? 1 : a + (b - a) * ease((t - clock.startOf(l.in) - l.from) / (l.to - l.from));
  }));
}
