import type { PatternDefinition } from "../patterns/types";
import { pairOf, type Design } from "./draw";

/** One message that must get from one box to another. */
export interface Hop {
  from: string;
  to: string;
}
/** One thing the design must be able to do, taken from a step of the lesson. */
export interface Beat {
  title: string;
  hops: Hop[];
}

const samePair = (a: Hop, b: Hop) => pairOf(a.from, a.to) === pairOf(b.from, b.to);

/** The messages of a lesson, step by step. An answer on the same line doesn't count again. */
export function beatsOf(lesson: Pick<PatternDefinition, "build" | "defaultConfig">, design: Design): Beat[] {
  const beats: Beat[] = [];
  for (const step of lesson.build(lesson.defaultConfig)) {
    const hops: Hop[] = [];
    for (const packet of [step.packet, ...(step.traffic ?? [])]) {
      const edge = step.edges.find((e) => e.id === packet?.edgeId);
      if (!packet || !edge) continue;
      const hop = packet.reverse ? { from: edge.target, to: edge.source } : { from: edge.source, to: edge.target };
      // Some lines only exist for a moment, so nobody can be asked to draw them.
      if (design.lines.some((l) => samePair(l, hop)) && !hops.some((h) => samePair(h, hop))) hops.push(hop);
    }
    if (hops.length > 0) beats.push({ title: step.title, hops });
  }
  return beats;
}

/** A drawing: the boxes on the board, and the pairs (see `pairOf`) that have a line. */
export interface Drawing {
  boxes: readonly string[];
  pairs: readonly string[];
}

/**
 * The way a message takes through the drawing, or `null` when it can't get there.
 * It may pass through boxes the lesson doesn't have, such as a load balancer you added. `extra` says which those are.
 */
export function routeOf({ boxes, pairs }: Drawing, { from, to }: Hop, extra: (id: string) => boolean): string[] | null {
  if (!boxes.includes(from) || !boxes.includes(to)) return null;
  const queue = [[from]];
  const seen = new Set([from]);
  for (let way = queue.shift(); way; way = queue.shift()) {
    const here = way.at(-1)!;
    if (pairs.includes(pairOf(here, to))) return [...way, to];
    for (const next of boxes) {
      if (seen.has(next) || !extra(next) || !pairs.includes(pairOf(here, next))) continue;
      seen.add(next);
      queue.push([...way, next]);
    }
  }
  return null;
}

export interface BeatResult {
  beat: Beat;
  /** The lines a message travels, in order, up to where it stops. */
  way: Hop[];
  /** Why it stops: the message that can't be delivered, and the box that isn't there, if that's the reason. */
  stop: (Hop & { missing?: string }) | null;
}

export function runBeat(drawing: Drawing, beat: Beat, extra: (id: string) => boolean): BeatResult {
  const way: Hop[] = [];
  for (const hop of beat.hops) {
    const route = routeOf(drawing, hop, extra);
    if (!route) return { beat, way, stop: { ...hop, missing: [hop.from, hop.to].find((id) => !drawing.boxes.includes(id)) } };
    route.slice(1).forEach((to, i) => way.push({ from: route[i], to }));
  }
  return { beat, way, stop: null };
}
