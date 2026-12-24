import { expect, it } from "vitest";
import { LESSONS } from "../../patterns/catalog";
import { LINKS, NEIGHBOURS, layoutMap } from "./layout";

it.each([7, 11])("gives every lesson its own room with %i columns", (columns) => {
  const { at, width, height } = layoutMap(columns);
  const all = LESSONS.map(({ id }) => ({ id, ...at[id] }));
  for (const a of all) {
    expect(a.x).toBeGreaterThan(50);
    expect(a.x).toBeLessThan(width - 50);
    expect(a.y).toBeGreaterThan(20);
    expect(a.y).toBeLessThan(height - 20);
    for (const b of all) if (a.id < b.id) expect(Math.abs(a.x - b.x) >= 118 || Math.abs(a.y - b.y) >= 66, `${a.id} and ${b.id}`).toBe(true);
  }
  expect(layoutMap(columns)).toEqual(layoutMap(columns));
});

it("links every lesson, and names every pair once", () => {
  expect(new Set(LINKS.map((l) => l.toSorted().join())).size).toBe(LINKS.length);
  for (const { id } of LESSONS) expect(NEIGHBOURS[id].size, id).toBeGreaterThan(1);
});
