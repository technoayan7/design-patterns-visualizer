import type { SimStep } from "../patterns/types";
import { STEP_BASE_MS } from "./theme";

/** About 250 words a minute, plus a moment to look at the diagram. */
const WORD_MS = 240;
const LOOK_MS = 1500;

/** How long auto-play stays on a step at 1x: long enough to read its title, text and insight. */
export function readingMs(step: Pick<SimStep, "title" | "narrative" | "insight">): number {
  const words = `${step.title} ${step.narrative} ${step.insight}`.split(/\s+/).filter(Boolean).length;
  return Math.max(STEP_BASE_MS, LOOK_MS + words * WORD_MS);
}
