import { NEWS_LEGS, ease, type ChapterId, type Clock, type EdgeId, type Stop } from "../../journey/foodOrder";
import { curve, pointOn } from "../../patterns/route";
import type { Side, Waypoint } from "../../patterns/types";
import type { Point } from "./pen";

export type Shape = "wide" | "tall";
interface World {
  at: Record<Stop, Point>;
  /** Room for all parts together. */
  all: Point & { w: number; h: number };
  /** The way along each line; 60 pieces are enough to look round. */
  lines: Record<EdgeId, Point[]>;
}

const PIECES = 60;
type Route = [from: Stop, out: Side, to: Stop, into: Side, via?: Waypoint[]];

function build(at: World["at"], all: World["all"], routes: Record<EdgeId, Route>): World {
  const lines = Object.fromEntries(
    Object.entries(routes).map(([id, [from, out, to, into, via]]) => {
      const way = curve(at[from], out, at[to], into, via);
      return [id, Array.from({ length: PIECES + 1 }, (_, i) => pointOn(way, i / PIECES))];
    }),
  ) as World["lines"];
  return { at, all, lines };
}

/** The same seven parts, laid out for a wide and for a tall screen. */
export const WORLDS: Record<Shape, World> = {
  wide: build(
    { phone: { x: 0, y: 0 }, gate: { x: 620, y: 0 }, service: { x: 1240, y: 0 }, db: { x: 1860, y: 0 }, live: { x: 620, y: 680 }, queue: { x: 1240, y: 680 }, kitchen: { x: 1860, y: 680 } },
    { x: 930, y: 360, w: 2300, h: 1330 },
    {
      "phone-gate": ["phone", "r", "gate", "l"],
      "gate-service": ["gate", "r", "service", "l"],
      "service-db": ["service", "r", "db", "l"],
      "service-queue": ["service", "b", "queue", "t"],
      "queue-kitchen": ["queue", "r", "kitchen", "l"],
      "kitchen-live": ["kitchen", "b", "live", "b", [{ x: 1240, y: 985, dx: -1, dy: 0 }]],
      "live-phone": ["live", "l", "phone", "b"],
    },
  ),
  tall: build(
    { phone: { x: 0, y: 0 }, gate: { x: 620, y: 0 }, service: { x: 620, y: 620 }, db: { x: 0, y: 620 }, queue: { x: 0, y: 1240 }, kitchen: { x: 620, y: 1240 }, live: { x: 310, y: 1820 } },
    { x: 270, y: 880, w: 1380, h: 2420 },
    {
      "phone-gate": ["phone", "r", "gate", "l"],
      "gate-service": ["gate", "b", "service", "t"],
      "service-db": ["service", "l", "db", "r"],
      "service-queue": ["service", "b", "queue", "t"],
      "queue-kitchen": ["queue", "r", "kitchen", "l"],
      "kitchen-live": ["kitchen", "b", "live", "r"],
      "live-phone": ["live", "l", "phone", "l", [{ x: -330, y: 1240, dx: 0, dy: -1 }, { x: -330, y: 420, dx: 0, dy: -1 }]],
    },
  ),
};

/** The point `p` (0 to 1) along a line. */
export function along(line: readonly Point[], p: number): Point {
  const spot = Math.min(Math.max(p, 0), 1) * (line.length - 1);
  const i = Math.min(Math.floor(spot), line.length - 2);
  const rest = spot - i;
  return { x: line[i].x + (line[i + 1].x - line[i].x) * rest, y: line[i].y + (line[i + 1].y - line[i].y) * rest };
}

/** The first part of a line, up to `p`. */
export const upTo = (line: readonly Point[], p: number) => (p >= 1 ? line : [...line.slice(0, Math.ceil(p * (line.length - 1))), along(line, p)]);

/** What the camera looks at: the middle, and how much of the world must fit. */
export interface Camera extends Point {
  /** World units that fit across the free part of the screen, as a natural logarithm: equal steps look equally fast. */
  far: number;
}

interface Shot {
  in: ChapterId;
  from: number;
  lasts: number;
  see: Stop | "all";
  size: [number, number];
  /** Rises on the way, to show where it is going. */
  rise?: number;
}

const CLOSE: [number, number] = [540, 560];
const PHONE: [number, number] = [400, 560];
/** The phone's name is far above its middle. */
const PHONE_UP = 22;
const SHOTS: Shot[] = [
  { in: "tap", from: 0, lasts: 3, see: "phone", size: PHONE },
  { in: "gate", from: 0, lasts: 2, see: "gate", size: CLOSE, rise: 0.25 },
  { in: "service", from: 0, lasts: 2, see: "service", size: CLOSE, rise: 0.25 },
  { in: "save", from: 0, lasts: 1.8, see: "db", size: CLOSE, rise: 0.25 },
  { in: "note", from: 0, lasts: 2.9, see: "queue", size: [600, 520], rise: 0.45 },
  { in: "answer", from: 0, lasts: 3, see: "phone", size: PHONE, rise: 0.9 },
  { in: "dark", from: 0, lasts: 2.4, see: "kitchen", size: CLOSE, rise: 0.9 },
  { in: "dark", from: 4, lasts: 1.6, see: "queue", size: [600, 520], rise: 0.2 },
  { in: "cook", from: 0, lasts: 2, see: "queue", size: [600, 520], rise: 0.7 },
  { in: "cook", from: 2.1, lasts: 1.6, see: "kitchen", size: CLOSE, rise: 0.2 },
  { in: "news", from: NEWS_LEGS[0].from, lasts: 2, see: "live", size: CLOSE, rise: 0.5 },
  { in: "news", from: NEWS_LEGS[1].from, lasts: 2, see: "phone", size: PHONE, rise: 0.5 },
  { in: "end", from: 0, lasts: 3.4, see: "all", size: [0, 0] },
];

/** Where the camera is at a moment. `free`: the part of the screen that no words cover. */
export function cameraAt(clock: Clock, t: number, shape: Shape, free: { w: number; h: number }): Camera {
  const { at, all } = WORLDS[shape];
  const target = ({ see, size: [w, h] }: Shot): Camera => {
    const box = see === "all" ? all : { ...at[see], w, h };
    return { x: box.x, y: box.y - (see === "phone" ? PHONE_UP : 0), far: Math.log(Math.max(box.w / free.w, box.h / free.h)) };
  };
  const shots = SHOTS.filter((s) => clock.startOf(s.in) + s.from <= t);
  const now = shots.at(-1) ?? SHOTS[0];
  const goal = target(now);
  // It starts above the phone and comes down.
  const from = shots.length > 1 ? target(shots.at(-2)!) : { x: goal.x + 260, y: goal.y + 90, far: goal.far + 0.9 };
  const p = Math.min(1, (t - clock.startOf(now.in) - now.from) / now.lasts);
  const e = ease(p);
  const same = shots.length > 1 && from.x === goal.x && from.y === goal.y;
  const rise = same ? 0 : (now.rise ?? 0) * Math.sin(Math.PI * e);
  return { x: from.x + (goal.x - from.x) * e, y: from.y + (goal.y - from.y) * e, far: from.far + (goal.far - from.far) * e + rise };
}
