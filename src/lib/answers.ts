import { useSyncExternalStore } from "react";
import { isPatternId } from "../patterns/catalog";
import { LEVELS, type Level, type PatternId } from "../patterns/types";
import { savedStore } from "./storage";

/** How well a question went, and when to ask it again. */
export interface Answer {
  level: Level;
  /** How often in a row you knew it; 0 when you missed it last time. */
  streak: number;
  /** The day it comes back, as a day number. */
  due: number;
}
/** Saved answers by question key (see `keyOf`). */
export type Answers = Record<string, Answer>;

/** Days until a question comes back: missed, then known once, twice, three times or more. */
export const WAIT_DAYS = [1, 7, 30, 90] as const;

export const keyOf = (lesson: PatternId, question: string) => `${lesson}: ${question}`;
export const lessonOf = (key: string) => key.slice(0, key.indexOf(": "));

/** Today as a number that goes up by one at midnight, local time. */
export const today = (now = new Date()) => Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);

/** The new entry after an answer. Knowing a question before its day doesn't move it: that proves little. */
export function grade(before: Answer | undefined, level: Level, knewIt: boolean, day: number): Answer {
  if (!knewIt) return { level, streak: 0, due: day + WAIT_DAYS[0] };
  if (before && before.due > day) return before;
  const streak = (before?.streak ?? 0) + 1;
  return { level, streak, due: day + WAIT_DAYS[Math.min(streak, WAIT_DAYS.length - 1)] };
}

/** Reads saved answers and drops anything that isn't valid. */
export function parseAnswers(raw: string | null): Answers {
  try {
    const entries = Object.entries((JSON.parse(raw ?? "") ?? {}) as Record<string, Partial<Answer> | null>);
    return Object.fromEntries(
      entries.filter(([key, a]) => isPatternId(lessonOf(key)) && a && LEVELS.includes(a.level as Level) && Number.isInteger(a.streak) && Number.isInteger(a.due)),
    ) as Answers;
  } catch {
    return {};
  }
}

const store = savedStore("dpv-answers", parseAnswers);
export const getAnswers = store.get;
export const useAnswers = () => useSyncExternalStore(store.subscribe, store.get);
export const forgetAnswers = () => store.set({});

export function saveAnswer(lesson: PatternId, level: Level, question: string, knewIt: boolean) {
  const answers = store.get();
  const key = keyOf(lesson, question);
  store.set({ ...answers, [key]: grade(answers[key], level, knewIt, today()) });
}
