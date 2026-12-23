import { estimateSize } from "../patterns/layout";
import type { Side, SimEdge, SimStep } from "../patterns/types";
import type { Spots } from "./types";

type Spot = readonly [number, number];

/** Which sides a line uses, from where its two boxes are. */
function sidesOf([fromCol, fromRow]: Spot, [toCol, toRow]: Spot, taken: (spot: Spot) => boolean): [Side, Side] {
  if (fromRow === toRow) return fromCol < toCol ? ["r", "l"] : ["l", "r"];
  if (fromCol !== toCol) return fromRow < toRow ? ["b", "t"] : ["t", "b"];
  // Another box between them in the same column: go around it, on the outside.
  const [top, bottom] = [Math.min(fromRow, toRow), Math.max(fromRow, toRow)];
  for (let row = top + 1; row < bottom; row++) if (taken([fromCol, row])) return fromCol === 0 ? ["l", "l"] : ["r", "r"];
  return fromRow < toRow ? ["b", "t"] : ["t", "b"];
}

/** Puts every box in its cell of a grid, in the same place on every step. */
export function placeOnGrid(steps: SimStep[], spots: Spots, gap: { x: number; y: number }): SimStep[] {
  const size = new Map<string, { w: number; h: number }>();
  for (const node of steps.flatMap((s) => s.nodes)) {
    const now = estimateSize(node);
    const before = size.get(node.id) ?? { w: 0, h: 0 };
    size.set(node.id, { w: Math.max(before.w, now.w), h: Math.max(before.h, now.h) });
  }
  const spotOf = (id: string) => {
    const spot = spots[id];
    if (!spot) throw new Error(`No place on the grid for "${id}"`);
    return spot;
  };
  const widest = (axis: 0 | 1, i: number) => Math.max(0, ...[...size].filter(([id]) => spotOf(id)[axis] === i).map(([, s]) => (axis === 0 ? s.w : s.h)));
  const start = (axis: 0 | 1, i: number) => Array.from({ length: i }, (_, k) => widest(axis, k) + (axis === 0 ? gap.x : gap.y)).reduce((a, b) => a + b, 0);

  const at = new Map([...size].map(([id, s]) => {
    const [col, row] = spotOf(id);
    return [id, { x: start(0, col) + (widest(0, col) - s.w) / 2, y: start(1, row) + (widest(1, row) - s.h) / 2 }];
  }));
  const taken = ([col, row]: Spot) => [...size.keys()].some((id) => spotOf(id)[0] === col && spotOf(id)[1] === row);
  const route = (e: SimEdge): SimEdge => {
    const [sh, th] = sidesOf(spotOf(e.source), spotOf(e.target), taken);
    return { ...e, sh, th, via: undefined, labelAt: undefined };
  };
  return steps.map((step) => ({ ...step, nodes: step.nodes.map((n) => ({ ...n, ...at.get(n.id)! })), edges: step.edges.map(route) }));
}
