import { LESSONS } from "../../patterns/catalog";
import { RELATED } from "../../patterns/links";
import type { LessonInfo, PatternId } from "../../patterns/types";
import { CATEGORY_META } from "../../lib/theme";

/** The levels of the map, from the thing people use down to the machines under it. */
export const LEVELS = ["Whole systems", "AI systems", "Building blocks", "Code", "Machines"] as const;

const levelOf = ({ category }: LessonInfo) => {
  if (category === "caseStudies") return 0;
  if (category === "distributed") return 2;
  return { ai: 1, hld: 2, lld: 3, infra: 4 }[CATEGORY_META[category].track];
};

/** Every pair of related lessons, once. */
export const LINKS: ReadonlyArray<readonly [PatternId, PatternId]> = LESSONS.flatMap(({ id }) =>
  RELATED[id].filter((to) => !RELATED[to].includes(id) || id < to).map((to) => [id, to] as const),
);

export const NEIGHBOURS: Record<PatternId, ReadonlySet<PatternId>> = Object.fromEntries(
  LESSONS.map(({ id }) => [id, new Set(LINKS.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : [])))]),
) as Record<PatternId, Set<PatternId>>;

/** Room for one star and its name. */
export const CELL = { w: 146, h: 104 };
const LEVEL_GAP = 54;

export interface MapLayout {
  width: number;
  height: number;
  at: Record<PatternId, { x: number; y: number }>;
  /** Top of each level. */
  levels: number[];
}

/** A small fixed push for every star, so the rows don't look like a table. */
const nudge = (i: number, range: number) => (((i * 2654435761) >>> 0) / 2 ** 32 - 0.5) * range;

/**
 * Places every lesson on its level, then swaps lessons as long as that makes the lines shorter.
 * Always gives the same map for the same number of columns.
 */
export function layoutMap(columns: number): MapLayout {
  const slots: Array<{ x: number; y: number }> = [];
  const ids: PatternId[] = [];
  const ranges: Array<[number, number]> = [];
  const levels: number[] = [];
  const width = (columns + 0.5) * CELL.w;
  let y = 0;
  LEVELS.forEach((_, level) => {
    const lessons = LESSONS.filter((l) => levelOf(l) === level);
    const rows = Math.ceil(lessons.length / columns);
    const start = slots.length;
    levels.push(y);
    for (let row = 0; row < rows; row++) {
      // Share the lessons over the rows, and move every second row half a step to the side.
      const from = Math.round((row * lessons.length) / rows);
      const count = Math.round(((row + 1) * lessons.length) / rows) - from;
      const step = Math.min(width / count, CELL.w * 1.25);
      const shift = count === columns ? ((row % 2) - 0.5) * 0.5 * CELL.w : 0;
      for (let i = 0; i < count; i++) {
        const n = slots.length;
        const free = Math.min(step - CELL.w, 40);
        slots.push({ x: width / 2 + shift + (i - (count - 1) / 2) * (count === columns ? CELL.w : step) + nudge(n, count === columns ? 0 : free), y: y + (row + 0.5) * CELL.h + nudge(n + 99, 16) });
      }
    }
    ids.push(...lessons.map((l) => l.id));
    ranges.push([start, slots.length]);
    y += rows * CELL.h + LEVEL_GAP;
  });

  const index = new Map(ids.map((id, i) => [id, i]));
  const category = new Map(LESSONS.map((l) => [l.id, l.category]));
  const slotOf = ids.map((_, i) => i);
  const pulls = ids.map((id) => {
    const near = [...NEIGHBOURS[id]].map((n) => ({ to: index.get(n)!, force: 1 }));
    const same = ids.filter((o) => o !== id && category.get(o) === category.get(id)).map((o) => ({ to: index.get(o)!, force: 0.25 }));
    return [...near, ...same];
  });
  const length = (a: number) =>
    pulls[a].reduce((sum, { to, force }) => {
      const [p, q] = [slots[slotOf[a]], slots[slotOf[to]]];
      return sum + force * ((p.x - q.x) ** 2 + (p.y - q.y) ** 2);
    }, 0);
  for (let better = true, round = 0; better && round < 40; round++) {
    better = false;
    for (const [from, to] of ranges) {
      for (let a = from; a < to; a++) {
        for (let b = a + 1; b < to; b++) {
          const before = length(a) + length(b);
          [slotOf[a], slotOf[b]] = [slotOf[b], slotOf[a]];
          if (length(a) + length(b) < before - 1) better = true;
          else [slotOf[a], slotOf[b]] = [slotOf[b], slotOf[a]];
        }
      }
    }
  }
  return { width, height: y - LEVEL_GAP, levels, at: Object.fromEntries(ids.map((id, i) => [id, slots[slotOf[i]]])) as MapLayout["at"] };
}
