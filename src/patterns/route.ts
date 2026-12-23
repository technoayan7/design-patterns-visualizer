import type { Side, SimEdge, Waypoint } from "./types";

export interface Point {
  x: number;
  y: number;
}
export interface Rect extends Point {
  w: number;
  h: number;
}
/** One cubic curve: start, two control points, end. */
type Cubic = [Point, Point, Point, Point];

const OUT: Record<Side, Point> = { l: { x: -1, y: 0 }, r: { x: 1, y: 0 }, t: { x: 0, y: -1 }, b: { x: 0, y: 1 } };
const SIDES: readonly Side[] = ["l", "r", "t", "b"];
/** Space between a line and a box it goes around. */
const CLEARANCE = 24;
const CHAR_W = 6.6;
const WRAP_AT = 15;

export function overlaps(a: Rect, b: Rect, slack = 0): boolean {
  return a.x + slack < b.x + b.w && b.x + slack < a.x + a.w && a.y + slack < b.y + b.h && b.y + slack < a.y + a.h;
}

export function anchor(box: Rect, side: Side): Point {
  if (side === "l" || side === "r") return { x: side === "l" ? box.x : box.x + box.w, y: box.y + box.h / 2 };
  return { x: box.x + box.w / 2, y: side === "t" ? box.y : box.y + box.h };
}

/** How far a control point sits from its end: half the way forward, or a small loop when heading back. */
function reach(from: Point, to: Point, dir: Point): number {
  const ahead = (to.x - from.x) * dir.x + (to.y - from.y) * dir.y;
  return ahead >= 0 ? ahead / 2 : 6.25 * Math.sqrt(-ahead);
}

/** The curve from one box side to another, through any waypoints. */
export function curve(start: Point, sh: Side, end: Point, th: Side, via: readonly Waypoint[] = []): Cubic[] {
  const stops = [
    { ...start, dx: OUT[sh].x, dy: OUT[sh].y },
    ...via,
    { ...end, dx: -OUT[th].x, dy: -OUT[th].y },
  ];
  return stops.slice(1).map((b, i) => {
    const a = stops[i];
    const ka = reach(a, b, { x: a.dx, y: a.dy });
    const kb = reach(b, a, { x: -b.dx, y: -b.dy });
    return [a, { x: a.x + a.dx * ka, y: a.y + a.dy * ka }, { x: b.x - b.dx * kb, y: b.y - b.dy * kb }, b];
  });
}

export function toSvgPath(cubics: readonly Cubic[]): string {
  const [first] = cubics[0];
  return `M${first.x},${first.y}${cubics.map(([, c1, c2, b]) => ` C${c1.x},${c1.y} ${c2.x},${c2.y} ${b.x},${b.y}`).join("")}`;
}

/** The point at `t` (0 to 1); every cubic takes an equal share. */
export function pointOn(cubics: readonly Cubic[], t: number): Point {
  const at = Math.min(t * cubics.length, cubics.length - 1e-6);
  const [a, c1, c2, b] = cubics[Math.floor(at)];
  const u = at % 1;
  const v = 1 - u;
  const mix = (k: "x" | "y") => v ** 3 * a[k] + 3 * v * v * u * c1[k] + 3 * v * u * u * c2[k] + u ** 3 * b[k];
  return { x: mix("x"), y: mix("y") };
}

const SAMPLES = Array.from({ length: 49 }, (_, i) => (i + 1) / 50);

/** Boxes a line runs through (their outer 6 px don't count). */
export function boxesHit(cubics: readonly Cubic[], boxes: Iterable<[string, Rect]>): string[] {
  const points = SAMPLES.map((t) => pointOn(cubics, t));
  return [...boxes].filter(([, r]) => points.some((p) => p.x > r.x + 6 && p.x < r.x + r.w - 6 && p.y > r.y + 6 && p.y < r.y + r.h - 6)).map(([id]) => id);
}

function lengthOf(cubics: readonly Cubic[]): number {
  let last = cubics[0][0];
  let sum = 0;
  for (const t of SAMPLES) {
    const p = pointOn(cubics, t);
    sum += Math.hypot(p.x - last.x, p.y - last.y);
    last = p;
  }
  return sum;
}

/** Four ways around a block of boxes: over, under, left and right of it. */
function detours(block: Rect, from: Point, to: Point): Waypoint[][] {
  const x0 = block.x - CLEARANCE;
  const x1 = block.x + block.w + CLEARANCE;
  const y0 = block.y - CLEARANCE;
  const y1 = block.y + block.h + CLEARANCE;
  const dx = to.x >= from.x ? 1 : -1;
  const dy = to.y >= from.y ? 1 : -1;
  const across = (y: number): Waypoint[] => {
    const ends = [{ x: block.x, y, dx, dy: 0 }, { x: block.x + block.w, y, dx, dy: 0 }];
    return dx > 0 ? ends : ends.reverse();
  };
  const along = (x: number): Waypoint[] => {
    const ends = [{ x, y: block.y, dx: 0, dy }, { x, y: block.y + block.h, dx: 0, dy }];
    return dy > 0 ? ends : ends.reverse();
  };
  return [across(y0), across(y1), along(x0), along(x1)];
}

function around(rects: readonly Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return { x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
}

export type Route = Pick<SimEdge, "sh" | "th" | "via">;

/** Where the two ends of a line and the other boxes are in one step. Boxes grow and shrink between steps. */
export interface View {
  source: Rect;
  target: Rect;
  others: ReadonlyMap<string, Rect>;
}

export function lineIn(view: View, route: Route): Cubic[] {
  return curve(anchor(view.source, route.sh), route.sh, anchor(view.target, route.th), route.th, route.via);
}

/** The largest version of every other box over all views. */
function largest(views: readonly View[]): Map<string, Rect> {
  const all = new Map<string, Rect>();
  for (const { others } of views) for (const [id, r] of others) all.set(id, around([r, all.get(id) ?? r]));
  return all;
}

/**
 * Picks the sides a line leaves and enters by, and waypoints when no straight choice is clear.
 * `preferred` wins unless it runs through a box in any view. `taken` holds sides used by the line
 * going the other way between the same two boxes, so the pair doesn't lie on top of each other.
 */
export function routeEdge(views: readonly View[], preferred: Route, taken?: Route): Route {
  const obstacles = largest(views);
  let best: Route = preferred;
  let bestCost = Infinity;
  const consider = (route: Route): string[] => {
    const hit = new Set(views.flatMap((v) => boxesHit(lineIn(v, route), [...v.others, ["source", v.source], ["target", v.target]])));
    const cost =
      hit.size * 10_000 +
      lengthOf(lineIn(views[0], route)) +
      (route.sh === preferred.sh ? 0 : 90) +
      (route.th === preferred.th ? 0 : 90) +
      (route.via ? 160 : 0) +
      (taken && !taken.via && !route.via && taken.sh === route.th && taken.th === route.sh ? 2_000 : 0);
    if (cost < bestCost) {
      best = route;
      bestCost = cost;
    }
    return [...hit].filter((id) => obstacles.has(id));
  };

  consider(preferred);
  if (bestCost < 10_000 && !taken) return preferred;
  for (const sh of SIDES) for (const th of SIDES) consider({ sh, th });
  if (bestCost < 2_000) return best;

  for (const sh of SIDES) {
    for (const th of SIDES) {
      const direct = consider({ sh, th });
      for (let way = 0; way < 4; way++) {
        // A way around one box may meet the next: widen the block until the line is clear.
        const block = new Set(direct);
        for (let tries = 0; tries < 4 && block.size > 0; tries++) {
          const via = detours(around([...block].map((id) => obstacles.get(id)!)), anchor(views[0].source, sh), anchor(views[0].target, th))[way];
          const more = consider({ sh, th, via }).filter((id) => !block.has(id));
          if (more.length === 0) break;
          for (const id of more) block.add(id);
        }
      }
    }
  }
  return best;
}

export interface LabelBox {
  lines: string[];
  w: number;
  h: number;
}

/** Long labels take two lines, so they need less room between boxes. */
export function labelBox(text: string): LabelBox {
  let lines = [text];
  if (text.length > WRAP_AT && text.includes(" ")) {
    const words = text.split(" ");
    const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
    lines = splits.reduce((a, b) => (Math.max(...b.map((l) => l.length)) < Math.max(...a.map((l) => l.length)) ? b : a));
  }
  return { lines, w: Math.max(...lines.map((l) => l.length)) * CHAR_W + 14, h: lines.length * 15 + 5 };
}

/** Tried from the middle of the line outwards. */
const LABEL_SPOTS = Array.from({ length: 43 }, (_, i) => 0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.02);

/** Where on its line a label fits best in every view: off each box, and off the labels already placed. */
export function placeLabel(views: readonly View[], route: Route, label: LabelBox, labels: readonly Rect[]): { at: number; rects: Rect[] } {
  const lines = views.map((v) => lineIn(v, route));
  let best = { at: 0.5, rects: [] as Rect[] };
  let bestCost = Infinity;
  for (const at of LABEL_SPOTS) {
    const rects = lines.map((line) => {
      const p = pointOn(line, at);
      return { x: p.x - label.w / 2, y: p.y - label.h / 2, w: label.w, h: label.h };
    });
    const onBoxes = Math.max(...views.map((v, i) => [v.source, v.target, ...v.others.values()].filter((b) => overlaps(rects[i], b)).length));
    const cost = onBoxes * 10 + labels.filter((l) => rects.some((r) => overlaps(r, l))).length * 8 + Math.abs(at - 0.5);
    if (cost < bestCost) {
      best = { at, rects };
      bestCost = cost;
    }
  }
  return best;
}
