import { describe, expect, it } from "vitest";
import { buildSteps } from "../patterns";
import { PATTERNS } from "../patterns/all";
import { readingMs } from "./pace";
import { STEP_BASE_MS } from "./theme";

const words = (n: number) => Array(n).fill("word").join(" ");

describe("readingMs", () => {
  it("gives longer text more time", () => {
    expect(readingMs({ title: "Go", narrative: words(30), insight: "" })).toBeGreaterThan(readingMs({ title: "Go", narrative: words(10), insight: "" }));
  });

  it("never goes below the time the animation needs", () => {
    expect(readingMs({ title: "", narrative: "", insight: "" })).toBe(STEP_BASE_MS);
  });

  it("keeps every step readable, and none so long that playback looks stuck", () => {
    for (const pattern of PATTERNS) {
      for (const anti of [false, true]) {
        for (const step of buildSteps(pattern, pattern.defaultConfig, anti)) {
          const ms = readingMs(step);
          expect(ms, `${pattern.id}: ${step.title}`).toBeGreaterThan(3000);
          expect(ms, `${pattern.id}: ${step.title}`).toBeLessThan(20000);
        }
      }
    }
  });
});
