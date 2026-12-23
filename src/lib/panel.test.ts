import { describe, expect, it } from "vitest";
import { clampSize, parsePanel } from "./panel";

const USUAL = { sizes: {}, onLeft: false, minimized: false };

describe("the saved panel layout", () => {
  it("is the usual one when nothing, or something broken, was saved", () => {
    for (const raw of [null, "", "{", "null", "7", '{"sizes":null}']) expect(parsePanel(raw)).toEqual(USUAL);
  });

  it("keeps valid choices and drops the rest", () => {
    const raw = JSON.stringify({ sizes: { side: 45.5, bottom: 0, beside: "40", notesBelow: 120, other: 30 }, onLeft: true, minimized: "yes" });
    expect(parsePanel(raw)).toEqual({ sizes: { side: 45.5 }, onLeft: true, minimized: false });
  });
});

describe("clampSize", () => {
  it("turns pixels into percent", () => expect(clampSize(400, 1000, 300, 340)).toBe(40));
  it("keeps the panel at its smallest size", () => expect(clampSize(20, 1000, 300, 340)).toBe(30));
  it("leaves room for the diagram", () => expect(clampSize(990, 1000, 300, 340)).toBe(66));
  it("never fills everything, even when both can't fit", () => expect(clampSize(500, 300, 300, 340)).toBe(95));
});
