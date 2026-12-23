import { describe, expect, it } from "vitest";
import { loadLesson } from "../patterns";
import { BOX, DRAWABLE, arrange, compare, designOf, extraBoxes, bendAround, freeSpot, pairOf, type Placed } from "./draw";

const overlap = (a: Placed, b: Placed) => Math.abs(a.x - b.x) < BOX.w && Math.abs(a.y - b.y) < BOX.h;

describe("draw it yourself", () => {
  it.each(DRAWABLE.map((l) => l.id))("%s can be drawn", async (id) => {
    const design = designOf(await loadLesson(id));
    expect(design.boxes.length).toBeGreaterThanOrEqual(3);
    expect(new Set(design.boxes.map((b) => b.title)).size).toBe(design.boxes.length);
    // Every box is joined to something, so the answer has no loose ends.
    const joined = new Set(design.lines.flatMap((l) => [l.from, l.to]));
    expect(design.boxes.filter((b) => !joined.has(b.id))).toEqual([]);
    for (const direction of ["LR", "TB"] as const) {
      const placed = arrange(design, direction);
      expect(placed.some((a, i) => placed.slice(i + 1).some((b) => overlap(a, b)))).toBe(false);
    }
  });

  it("compares lines in either direction, and names what is missing or extra", async () => {
    const design = designOf(await loadLesson("cacheAside"));
    const [first, ...rest] = design.lines;
    const lost = design.boxes.find((b) => ![first.from, first.to].includes(b.id))!;
    const boxes = [...design.boxes.filter((b) => b !== lost).map((b) => b.id), "extra-0"];
    const result = compare(design, boxes, [pairOf(first.to, first.from), pairOf("extra-0", first.from)]);
    expect(result.rightLines).toEqual([first]);
    expect(result.missingLines).toEqual(rest);
    expect(result.missingBoxes).toEqual([lost]);
    expect(result.extraBoxes).toEqual(["extra-0"]);
    expect(result.extraLines).toEqual([pairOf("extra-0", first.from)]);
  });

  it("a perfect drawing has nothing missing and nothing extra", async () => {
    const design = designOf(await loadLesson("urlShortener"));
    const result = compare(design, design.boxes.map((b) => b.id), design.lines.map((l) => pairOf(l.from, l.to)));
    expect(result).toMatchObject({ missingBoxes: [], missingLines: [], extraBoxes: [], extraLines: [] });
  });

  it("adds boxes that the design doesn't have", async () => {
    const [design, a, b] = (await Promise.all((["urlShortener", "chatSystem", "newsFeed"] as const).map(loadLesson))).map(designOf);
    const extras = extraBoxes(design, [a, b], 3);
    expect(extras).toHaveLength(3);
    expect(extras.filter((e) => design.boxes.some((x) => x.title === e.title))).toEqual([]);
    expect(new Set(extras.map((e) => e.id)).size).toBe(3);
    expect(extraBoxes(design, [design], 3)).toEqual([]);
  });

  it("puts new boxes where nothing is in the way", () => {
    const placed: Placed[] = [{ id: "moved", x: 230, y: 10 }];
    for (let i = 0; i < 8; i++) placed.push({ id: String(i), ...freeSpot(placed, 3) });
    expect(placed.some((a, i) => placed.slice(i + 1).some((b) => overlap(a, b)))).toBe(false);
  });

  it("bends a line around a box in the way, and only then", () => {
    const column: Placed[] = [{ id: "a", x: 0, y: 0 }, { id: "b", x: 0, y: 110 }, { id: "c", x: 0, y: 220 }];
    expect(bendAround(column[0], column[1], column)).toBe(0);
    expect(Math.abs(bendAround(column[0], column[2], column))).toBeGreaterThan(BOX.w / 2);
  });
});
