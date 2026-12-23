import { describe, expect, it } from "vitest";
import { buildTrail } from "./trail";

const card = (left: number, top: number) => ({ left, right: left + 100, top, bottom: top + 60 });

describe("buildTrail", () => {
  it("lets the two cards of a row share a fork, and ends each line at the near edge of its card", () => {
    const { trunk, branches } = buildTrail([
      { hub: { x: 200, y: 0 }, topics: [card(0, 100), card(300, 100), card(0, 200)] },
      { hub: { x: 200, y: 400 }, topics: [] },
    ]);
    expect(branches.map((b) => b.end)).toEqual([{ x: 100, y: 130 }, { x: 300, y: 130 }, { x: 100, y: 230 }]);
    const starts = branches.map((b) => b.d.split(" ")[0]);
    expect(starts[0]).toBe(starts[1]);
    expect(starts[2]).not.toBe(starts[0]);
    expect(trunk.match(/C/g)).toHaveLength(3); // two forks and the next circle
    expect(trunk.endsWith("200,400")).toBe(true);
  });

  it("keeps the line straight when all cards are on one side", () => {
    const { trunk } = buildTrail([{ hub: { x: 20, y: 0 }, topics: [card(50, 100), card(50, 200)] }]);
    expect(new Set([...trunk.matchAll(/([\d.]+),/g)].map((m) => m[1]))).toEqual(new Set(["20"]));
  });

  it("copes with nothing to draw", () => expect(buildTrail([])).toEqual({ trunk: "", branches: [] }));
});
