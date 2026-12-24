import { graphlib, layout } from "@dagrejs/dagre";
import type { IconName } from "../components/flow/icons";
import { LESSONS } from "../patterns/catalog";
import type { PatternDefinition, PatternId, SimNode } from "../patterns/types";
import { CATEGORY_META } from "./theme";

export interface Box {
  id: string;
  title: string;
  /** What it is, such as "database" or "interface". */
  caption: string;
  icon: IconName;
}
export interface Line {
  /** The two boxes it joins. For a drawn line, the order means nothing. */
  from: string;
  to: string;
  label?: string;
}
export interface Design {
  boxes: Box[];
  lines: Line[];
}
export type Placed = { id: string; x: number; y: number };

export const BOX = { w: 188, h: 58 } as const;

/** Lessons with a diagram that can be drawn as boxes and lines. Interpreter has three boxes with the same name. */
export const DRAWABLE = LESSONS.filter((l) => CATEGORY_META[l.category].track !== "infra" && l.id !== "interpreter");
export const canDraw = (id: PatternId) => DRAWABLE.some((l) => l.id === id);

function toBox({ id, data }: SimNode): Box | null {
  if (data.kind === "infra" || data.kind === "stack") return { id, title: data.title, caption: data.caption, icon: data.icon };
  if (data.kind === "uml") return { id, title: data.title, caption: data.stereotype === "client" || data.stereotype === "external" ? (data.note ?? "outside the design") : data.stereotype, icon: data.icon ?? "box" };
  return null;
}

/** One name for a pair of boxes, in either order. */
export const pairOf = (a: string, b: string) => [a, b].toSorted().join(" ~ ");

/** The finished diagram of a lesson, with one line for each pair of boxes. */
export function designOf(lesson: Pick<PatternDefinition, "build" | "defaultConfig">): Design {
  const last = lesson.build(lesson.defaultConfig).at(-1);
  const boxes = (last?.nodes ?? []).map(toBox).filter((b) => b !== null);
  const lines = new Map<string, Line>();
  for (const e of last?.edges ?? []) {
    const pair = pairOf(e.source, e.target);
    if (!lines.has(pair)) lines.set(pair, { from: e.source, to: e.target, label: e.label });
  }
  return { boxes, lines: [...lines.values()] };
}

/** "server-2", "Spot 1" and "a – l" say nothing outside their own lesson, and a person never belongs in a design. */
const standsAlone = (box: Box) => !/[ -]\w$|–/.test(box.title) && box.icon !== "phone" && box.icon !== "users";

/** Boxes from related lessons that this design doesn't have. They make you think about what belongs. */
export function extraBoxes(design: Design, others: Design[], count: number): Box[] {
  const names = new Set(design.boxes.map((b) => b.title));
  const candidates = others.map((d) => d.boxes.filter(standsAlone));
  const extras: Box[] = [];
  // Take turns, so not all of them come from one lesson. The last boxes are the special ones.
  for (let i = 1; extras.length < count && candidates.some((c) => c.length >= i); i++) {
    for (const boxes of candidates) {
      const box = boxes.at(-i);
      if (!box || names.has(box.title) || extras.length === count) continue;
      names.add(box.title);
      extras.push({ ...box, id: `extra-${extras.length}` });
    }
  }
  return extras;
}

export interface Result {
  rightBoxes: Box[];
  missingBoxes: Box[];
  rightLines: Line[];
  missingLines: Line[];
  /** Ids of boxes, and pairs, that the lesson doesn't have. */
  extraBoxes: string[];
  extraLines: string[];
}

export function compare(design: Design, boxes: string[], pairs: string[]): Result {
  const has = (line: Line) => pairs.includes(pairOf(line.from, line.to));
  const known = new Set(design.lines.map((l) => pairOf(l.from, l.to)));
  return {
    rightBoxes: design.boxes.filter((b) => boxes.includes(b.id)),
    missingBoxes: design.boxes.filter((b) => !boxes.includes(b.id)),
    rightLines: design.lines.filter(has),
    missingLines: design.lines.filter((l) => !has(l)),
    extraBoxes: boxes.filter((id) => !design.boxes.some((b) => b.id === id)),
    extraLines: pairs.filter((p) => !known.has(p)),
  };
}

/** Places the boxes of a finished design: left to right, or top to bottom on phones. */
export function arrange(design: Design, direction: "LR" | "TB"): Placed[] {
  const g = new graphlib.Graph();
  g.setGraph({ rankdir: direction, ranksep: 56, nodesep: 34 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const b of design.boxes) g.setNode(b.id, { width: BOX.w, height: BOX.h });
  // Leave room for the words on a line.
  for (const l of design.lines) g.setEdge(l.from, l.to, direction === "LR" ? { width: (l.label?.length ?? 0) * 6.6 + 14, height: 22, labelpos: "c" } : { width: 0, height: 22, labelpos: "c" });
  layout(g);
  return design.boxes.map(({ id }) => ({ id, x: g.node(id).x - BOX.w / 2, y: g.node(id).y - BOX.h / 2 }));
}

/** The first free place in a grid with `columns` columns. */
export function freeSpot(placed: readonly Placed[], columns: number): { x: number; y: number } {
  for (let i = 0; ; i++) {
    const x = (i % columns) * (BOX.w + 52);
    const y = Math.floor(i / columns) * (BOX.h + 52);
    if (placed.every((p) => Math.abs(p.x - x) >= BOX.w + 12 || Math.abs(p.y - y) >= BOX.h + 12)) return { x, y };
  }
}

const middle = (p: Placed) => ({ x: p.x + BOX.w / 2, y: p.y + BOX.h / 2 });

/** The point halfway along a line that bends `bend` pixels to the side, and the control point that makes it do so. */
export function curveOf(from: { x: number; y: number }, to: { x: number; y: number }, bend: number) {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const side = { x: (-(to.y - from.y) / length) * bend, y: ((to.x - from.x) / length) * bend };
  const mid = { x: (from.x + to.x) / 2 + side.x, y: (from.y + to.y) / 2 + side.y };
  return { mid, control: { x: mid.x + side.x, y: mid.y + side.y } };
}

/** How far a line must bend so that it doesn't run behind another box. 0 is a straight line. */
export function bendAround(from: Placed, to: Placed, all: readonly Placed[]): number {
  const a = middle(from);
  const b = middle(to);
  const others = all.filter((p) => p.id !== from.id && p.id !== to.id);
  const hits = (bend: number) => {
    const { control: c } = curveOf(a, b, bend);
    return others.filter((p) => {
      for (let t = 0; t <= 1; t += 0.05) {
        const x = (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t ** 2 * b.x;
        const y = (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t ** 2 * b.y;
        if (x > p.x - 6 && x < p.x + BOX.w + 6 && y > p.y - 6 && y < p.y + BOX.h + 6) return true;
      }
      return false;
    }).length;
  };
  let best = { bend: 0, hits: hits(0) };
  for (const size of [50, 80, 120, 160]) {
    for (const bend of [size, -size]) {
      if (best.hits === 0) return best.bend;
      const count = hits(bend);
      if (count < best.hits) best = { bend, hits: count };
    }
  }
  return best.bend;
}
