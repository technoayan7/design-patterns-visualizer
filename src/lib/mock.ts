import { useSyncExternalStore } from "react";
import { isPatternId, lessonInfo } from "../patterns/catalog";
import type { PatternId } from "../patterns/types";
import { savedStore } from "./storage";

/** The kinds of lesson that make a good 45-minute question. */
const MOCK_CATEGORIES = ["caseStudies", "objectDesign"] as const;
export const canMock = (id: PatternId) => id === "aiChat" || MOCK_CATEGORIES.some((c) => c === lessonInfo(id).category);

/** How many parts a mock interview has (see `INTERVIEW_STEPS`). */
export const PARTS = 6;

/** A mock interview, running, paused or finished. All times are in milliseconds. */
export interface Mock {
  lesson: PatternId;
  /** The part you are in, from 0. `PARTS` means finished. */
  part: number;
  /** Time used for each part, without the stretch that runs now. */
  spent: number[];
  /** When the clock was started last, or `null` while paused. */
  since: number | null;
  notes: string[];
  /** The questions the interviewer asks in "Go deeper". */
  questions: string[];
}

export const startMock = (lesson: PatternId, questions: string[], now: number): Mock => ({
  lesson,
  part: 0,
  spent: Array(PARTS).fill(0),
  since: now,
  notes: Array(PARTS).fill(""),
  questions,
});

/** Time used for one part so far. */
export const timeIn = (mock: Mock, part: number, now: number) => mock.spent[part] + (part === mock.part && mock.since !== null ? now - mock.since : 0);
export const totalTime = (mock: Mock, now: number) => mock.spent.reduce((sum, _, part) => sum + timeIn(mock, part, now), 0);

export const pause = (mock: Mock, now: number): Mock => ({ ...mock, spent: mock.spent.map((_, part) => timeIn(mock, part, now)), since: null });
export const resume = (mock: Mock, now: number): Mock => (mock.since === null && mock.part < PARTS ? { ...mock, since: now } : mock);
/** Goes to the next part. After the last one, the clock stops. */
export function nextPart(mock: Mock, now: number): Mock {
  const part = Math.min(mock.part + 1, PARTS);
  return { ...pause(mock, now), part, since: part < PARTS ? now : null };
}
export const writeNote = (mock: Mock, text: string): Mock => ({ ...mock, notes: mock.notes.map((n, part) => (part === mock.part ? text : n)) });

/** "4:05", and "-1:20" when the time is up. */
export function clock(ms: number): string {
  const seconds = Math.abs(ms < 0 ? Math.floor(ms / 1000) : Math.ceil(ms / 1000));
  return `${ms < 0 && seconds > 0 ? "-" : ""}${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const isList = (x: unknown, type: string, length?: number) => Array.isArray(x) && (length === undefined || x.length === length) && x.every((v) => typeof v === type);

/** Reads a saved interview. A clock that was still running is stopped, because nobody was there. */
export function parseMock(raw: string | null): { mock: Mock | null } {
  try {
    const mock = (JSON.parse(raw ?? "") as { mock: Mock | null }).mock;
    const ok =
      mock && isPatternId(mock.lesson) && Number.isInteger(mock.part) && mock.part >= 0 && mock.part <= PARTS && isList(mock.spent, "number", PARTS) && isList(mock.notes, "string", PARTS) && isList(mock.questions, "string");
    return { mock: ok ? { ...mock, since: null } : null };
  } catch {
    return { mock: null };
  }
}

const store = savedStore("dpv-mock", parseMock);
export const getMock = () => store.get().mock;
export const setMock = (mock: Mock | null) => store.set({ mock });
export const useMock = () => useSyncExternalStore(store.subscribe, getMock);
