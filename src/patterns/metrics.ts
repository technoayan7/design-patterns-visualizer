import type { SimEdge, SimStep } from "./types";

export interface CouplingStats {
  /** Distinct hard-wired (`chaos`) dependencies across the whole run. */
  hardWired: number;
  /** The most outgoing dependencies any single node holds. */
  maxFanOut: number;
  /** Title of the node with that fan-out. */
  hub: string;
  /** 0–100, higher is worse. */
  score: number;
}

export function couplingStats(steps: SimStep[]): CouplingStats {
  const edges = new Map<string, SimEdge>();
  const titles = new Map<string, string>();
  for (const step of steps) {
    for (const e of step.edges) edges.set(e.id, e);
    for (const n of step.nodes) titles.set(n.id, n.data.title);
  }
  const fanOut = new Map<string, Set<string>>();
  let hardWired = 0;
  for (const e of edges.values()) {
    if (e.variant === "chaos") hardWired++;
    if (e.variant === "inherit") continue;
    const set = fanOut.get(e.source) ?? new Set<string>();
    set.add(e.target);
    fanOut.set(e.source, set);
  }
  let hubId = "";
  let maxFanOut = 0;
  for (const [id, targets] of fanOut) {
    if (targets.size > maxFanOut) {
      maxFanOut = targets.size;
      hubId = id;
    }
  }
  const score = Math.min(100, hardWired * 14 + Math.max(0, maxFanOut - 1) * 9);
  return { hardWired, maxFanOut, hub: titles.get(hubId) ?? "—", score };
}

/** Which node receives the packet in a step (the target, or the source for a return value). */
export function packetReceiver(step: SimStep): string | null {
  if (!step.packet) return null;
  const edge = step.edges.find((e) => e.id === step.packet?.edgeId);
  if (!edge) return null;
  return step.packet.reverse ? edge.source : edge.target;
}
