import { expect, test } from "vitest";
import { loadLesson } from "../patterns";
import { parseCode } from "../patterns/code";
import { estimateSize } from "../patterns/layout";
import type { SimStep } from "../patterns/types";
import { MAX_LINES } from "../patterns/validate";
import { placeOnGrid } from "./grid";
import { paymentWorld as world } from "./payment";
import type { Placement } from "./types";

const lesson = await loadLesson(world.lesson);
const system = lesson.build(lesson.defaultConfig);

function checkPlaces(steps: SimStep[], place: Placement) {
  for (const spots of [place.wide, place.phone]) {
    expect(new Set(Object.values(spots).map(String)).size).toBe(Object.keys(spots).length); // one box per cell
    for (const step of placeOnGrid(steps, spots, { x: 60, y: 60 })) {
      const boxes = step.nodes.map((n) => ({ ...n, ...estimateSize(n) }));
      for (const [i, a] of boxes.entries())
        for (const b of boxes.slice(i + 1)) expect(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y, `${a.id} touches ${b.id}`).toBe(true);
    }
  }
  expect(Math.max(...Object.values(place.phone).map(([col]) => col))).toBeLessThanOrEqual(1);
}

test("every box of the system has its place", () => checkPlaces(system, world.place));

test.each(world.rooms.map((r) => [r.box, r] as const))("the room behind %s is complete", (_, room) => {
  expect(system.at(-1)?.nodes.some((n) => n.id === room.box)).toBe(true);
  expect(room.steps.at(0)?.nodes.some((n) => n.id === room.codeBox)).toBe(true);
  checkPlaces(room.steps, room.place);
  for (const [lang, source] of Object.entries(room.code)) {
    const { lines, tags } = parseCode(source);
    expect(lines.length, lang).toBeLessThanOrEqual(MAX_LINES.code);
    expect(Object.keys(tags).toSorted(), lang).toEqual([...new Set(room.steps.map((s) => s.codeTag))].toSorted());
  }
});
