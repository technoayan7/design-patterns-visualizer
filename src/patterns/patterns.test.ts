import { describe, expect, it } from "vitest";
import { PATTERNS, buildSteps, loadSnippets } from "./index";
import { parseCode } from "./code";
import { tokenize } from "../components/inspector/highlight";
import { validatePattern } from "./validate";

describe("parseCode", () => {
  it("strips «tag» markers and records zero-based line numbers", () => {
    const parsed = parseCode("\na();\nb(); «go»\n");
    expect(parsed.lines).toEqual(["a();", "b();"]);
    expect(parsed.tags).toEqual({ go: 1 });
  });
});

describe("tokenize", () => {
  it("treats # as a comment only in Python", () => {
    expect(tokenize("x = 1 # hi", "python").at(-1)).toEqual({ kind: "comment", text: "# hi" });
    expect(tokenize("#include <x>", "cpp")[0].kind).toBe("punct");
  });
});

describe.each(PATTERNS.map((p) => [p.id, p] as const))("%s", (_id, pattern) => {
  it("is consistent across steps, edges and all five languages", async () => {
    const snippets = await loadSnippets(pattern);
    expect(validatePattern(pattern, snippets)).toEqual([]);
  });

  it("lays out without throwing in both modes", () => {
    for (const anti of [false, true]) {
      const steps = buildSteps(pattern, pattern.defaultConfig, anti);
      expect(steps.length).toBeGreaterThan(1);
      for (const s of steps) for (const n of s.nodes) expect(Number.isFinite(n.x + n.y)).toBe(true);
    }
  });
});
