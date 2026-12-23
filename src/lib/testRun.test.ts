import { describe, expect, it } from "vitest";
import { PATTERNS } from "../patterns/all";
import { CHALLENGES } from "../patterns/challenges";
import { DRAWABLE, designOf, pairOf } from "./draw";
import { beatsOf, routeOf, runBeat } from "./testRun";

const lessonOf = (id: string) => PATTERNS.find((p) => p.id === id)!;
const noExtra = () => false;

describe("running a drawing", () => {
  it.each(DRAWABLE.map((l) => l.id))("%s: the lesson's own design passes every step", (id) => {
    const lesson = lessonOf(id);
    const design = designOf(lesson);
    const drawing = { boxes: design.boxes.map((b) => b.id), pairs: design.lines.map((l) => pairOf(l.from, l.to)) };
    const beats = beatsOf(lesson, design);
    expect(beats.length).toBeGreaterThan(1);
    for (const beat of beats) expect(runBeat(drawing, beat, noExtra).stop, beat.title).toBeNull();
  });

  it("stops at the first line that isn't there, and says which box is missing", () => {
    const beat = { title: "", hops: [{ from: "a", to: "b" }, { from: "b", to: "c" }] };
    expect(runBeat({ boxes: ["a", "b", "c"], pairs: ["a ~ b"] }, beat, noExtra)).toMatchObject({ way: [{ from: "a", to: "b" }], stop: { from: "b", to: "c", missing: undefined } });
    expect(runBeat({ boxes: ["a", "b"], pairs: ["a ~ b"] }, beat, noExtra).stop?.missing).toBe("c");
  });

  it("may pass through a box you added, but not through another box of the lesson", () => {
    const drawing = { boxes: ["a", "b", "lb"], pairs: ["a ~ lb", "b ~ lb"] };
    expect(routeOf(drawing, { from: "a", to: "b" }, (id) => id === "lb")).toEqual(["a", "lb", "b"]);
    expect(routeOf(drawing, { from: "a", to: "b" }, noExtra)).toBeNull();
  });
});

describe("bad days", () => {
  it("has three for every whole system", () => {
    expect(Object.keys(CHALLENGES).toSorted()).toEqual(PATTERNS.filter((p) => p.category === "caseStudies").map((p) => p.id).toSorted());
  });

  it.each(Object.entries(CHALLENGES))("%s: names real boxes and lines, and keeps it short", (id, challenges) => {
    const design = designOf(lessonOf(id));
    const pairs = design.lines.map((l) => pairOf(l.from, l.to));
    expect(challenges).toHaveLength(3);
    for (const c of challenges) {
      expect(design.boxes.map((b) => b.id)).toContain(c.at);
      expect(c.needs.length).toBeGreaterThan(0);
      for (const [a, b] of c.needs) expect(pairs, `${a} ~ ${b}`).toContain(pairOf(a, b));
      expect(new Set(c.answers).size).toBe(3);
      for (const text of [c.event, ...c.answers, c.safe]) expect(text.length, text).toBeLessThan(125);
      for (const text of [c.why, c.broken]) expect(text.length, text).toBeLessThan(200);
    }
  });
});
