import { CATEGORY_META } from "../lib/theme";
import { applyAutoLayout, type LayoutDirection } from "./layout";
import { couplingStats } from "./metrics";
import type { HeapEntry, PatternConfig, PatternDefinition, SimEdge, SimNode, SimStep } from "./types";

interface Graph {
  nodes: Map<string, SimNode>;
  edges: Map<string, SimEdge>;
}

const titleOf = (node?: SimNode) => (node && "title" in node.data ? node.data.title : undefined);

/** Latest version of every node / edge that appears anywhere in a run; a node whose title changes keeps its first one. */
function union(steps: SimStep[]): Graph {
  const nodes = new Map<string, SimNode>();
  const edges = new Map<string, SimEdge>();
  for (const step of steps) {
    for (const n of step.nodes) {
      const first = nodes.get(n.id);
      if (!first || titleOf(first) === titleOf(n)) nodes.set(n.id, n);
    }
    for (const e of step.edges) edges.set(e.id, e);
  }
  return { nodes, edges };
}

function heapFor(nodes: SimNode[], edges: SimEdge[], prevScore: number | null): HeapEntry[] {
  const stats = couplingStats([{ nodes, edges } as SimStep]);
  const dropped = prevScore !== null && stats.score < prevScore;
  return [
    { name: "tangle score", value: `${stats.score}${prevScore !== null && prevScore !== stats.score ? `  (was ${prevScore})` : ""}`, kind: dropped ? "new" : "value" },
    { name: "hard-coded links", value: String(stats.hardWired), kind: stats.hardWired ? "error" : "value" },
    { name: "most links from one class", value: `${stats.maxFanOut} · ${stats.hub}`, kind: "value" },
    { name: "classes on stage", value: String(nodes.length), kind: "value" },
  ];
}

/** System design counts boxes and links rather than coupling. */
function scaleHeap(nodes: SimNode[], edges: SimEdge[]): HeapEntry[] {
  const boxes = nodes.filter((n) => n.data.kind !== "group");
  return [
    { name: "boxes on stage", value: String(boxes.length), kind: "value" },
    { name: "connections", value: String(edges.length), kind: "value" },
  ];
}

function ghostOf(node: SimNode): SimNode {
  if (node.data.kind === "uml") return { ...node, data: { ...node.data, ghost: true, tone: "danger", activeMethod: undefined } };
  if (node.data.kind === "infra") return { ...node, data: { ...node.data, ghost: true, tone: "danger" } };
  if (node.data.kind === "stack") return { ...node, data: { ...node.data, tone: "danger" } };
  return node;
}

/** Groups only keep members that are on stage; empty groups disappear. */
function cleanGroups(nodes: SimNode[]): SimNode[] {
  // Repeat until stable: dropping an empty inner group can empty its outer group.
  let current = nodes;
  for (;;) {
    const ids = new Set(current.map((n) => n.id));
    let changed = false;
    const next = current.flatMap((n) => {
      if (n.data.kind !== "group") return [n];
      const members = n.data.members.filter((m) => ids.has(m));
      if (members.length === n.data.members.length) return [n];
      changed = true;
      return members.length ? [{ ...n, data: { ...n.data, members } }] : [];
    });
    if (!changed) return next;
    current = next;
  }
}

/**
 * Turns `def.refactor` into playable steps: start from the anti-pattern graph, apply each
 * move (cut / add / wire), end on the full pattern graph. Problems are pushed into `problems`.
 */
export function buildRefactor(def: PatternDefinition, config: PatternConfig = def.defaultConfig, problems: string[] = [], direction?: LayoutDirection): SimStep[] {
  const moves = def.refactor ?? [];
  if (moves.length === 0) return [];
  const hld = CATEGORY_META[def.category].track !== "lld";
  const heapOf = (ns: SimNode[], es: SimEdge[], prev: number | null) => (hld ? scaleHeap(ns, es) : heapFor(ns, es, prev));
  const anti = union(def.anti.build(config));
  const target = union(def.build(config));
  const nodes = new Map(anti.nodes);
  const edges = new Map(anti.edges);
  const steps: SimStep[] = [];

  const live = (): { nodes: SimNode[]; edges: SimEdge[] } => {
    const ns = [...nodes.values()];
    const es = [...edges.values()].filter((e) => nodes.has(e.source) && nodes.has(e.target));
    return { nodes: ns, edges: es };
  };

  const start = live();
  const startStats = couplingStats([start as SimStep]);
  steps.push({
    title: `Start: ${def.anti.title}`,
    narrative: hld
      ? "This is the simple setup. Each move below adds one piece and names the problem it fixes."
      : `This is the code without the pattern. It has **${startStats.hardWired} hard-coded** links, and **${startStats.hub}** talks to ${startStats.maxFanOut} ${startStats.maxFanOut === 1 ? "class" : "classes"} directly. Each move below removes one link while the program keeps working.`,
    insight: hld
      ? "Grow a design one bottleneck at a time. That is exactly how interviewers expect you to scale a system."
      : "Change the code in small moves. After each one it still builds and does the same job.",
    codeTag: moves[0].code,
    nodes: start.nodes,
    edges: start.edges,
    active: [...new Set(start.edges.filter((e) => e.variant === "chaos").map((e) => e.source))],
    heap: heapOf(start.nodes, start.edges, null),
  });
  let prevScore = startStats.score;

  moves.forEach((move, i) => {
    const at = `refactor move ${i + 1} "${move.title}"`;
    const cutNodes: SimNode[] = [];
    const cutEdges: SimEdge[] = [];
    for (const id of move.cut ?? []) {
      const node = nodes.get(id);
      const edge = edges.get(id);
      if (node) {
        cutNodes.push(node);
        nodes.delete(id);
        for (const e of [...edges.values()]) {
          if (e.source === id || e.target === id) {
            cutEdges.push(e);
            edges.delete(e.id);
          }
        }
      } else if (edge) {
        cutEdges.push(edge);
        edges.delete(id);
      } else problems.push(`${at}: cut id "${id}" is not on stage`);
    }
    const added: string[] = [];
    for (const id of move.add ?? []) {
      const node = target.nodes.get(id);
      if (!node) {
        problems.push(`${at}: add id "${id}" is not a node in the pattern run`);
        continue;
      }
      nodes.set(id, node);
      added.push(id);
    }
    const wired: SimEdge[] = [];
    for (const id of move.wire ?? []) {
      const edge = target.edges.get(id);
      if (!edge) {
        problems.push(`${at}: wire id "${id}" is not an edge in the pattern run`);
        continue;
      }
      if (!nodes.has(edge.source) || !nodes.has(edge.target)) {
        problems.push(`${at}: wire "${id}" needs ${edge.source} and ${edge.target} on stage first`);
        continue;
      }
      edges.set(id, edge);
      wired.push(edge);
    }

    const now = live();
    // Show what was cut one last time, red and dashed, so the change is visible.
    // A group that was replaced by another one around the same boxes isn't shown: the two titles would lie on top of each other.
    const replaced = (n: SimNode) => n.data.kind === "group" && n.data.members.some((m) => now.nodes.some((x) => x.data.kind === "group" && x.data.members.includes(m)));
    const shownNodes = [...now.nodes, ...cutNodes.filter((n) => !replaced(n)).map(ghostOf)];
    const shownIds = new Set(shownNodes.map((n) => n.id));
    const shownEdges = [
      ...now.edges,
      ...cutEdges.filter((e) => shownIds.has(e.source) && shownIds.has(e.target) && !now.edges.some((x) => x.id === e.id)).map((e) => ({ ...e, variant: "chaos" as const })),
    ];
    const packetEdge = wired[0] ?? shownEdges.find((e) => cutEdges.some((c) => c.id === e.id));
    const stats = couplingStats([now as SimStep]);
    steps.push({
      title: move.title,
      narrative: move.narrative,
      insight: move.insight,
      codeTag: move.code,
      nodes: shownNodes,
      edges: shownEdges,
      active: [...new Set([...added, ...wired.flatMap((e) => [e.source, e.target])])].filter((id) => shownIds.has(id)),
      packet: packetEdge
        ? wired[0]
          ? { edgeId: packetEdge.id, label: wired[0].label ?? "new link", tone: "success" }
          : { edgeId: packetEdge.id, label: hld ? "✂ removed" : "✂ cut", tone: "danger" }
        : undefined,
      heap: heapOf(now.nodes, now.edges, prevScore),
    });
    prevScore = stats.score;
  });

  const final = { nodes: [...target.nodes.values()], edges: [...target.edges.values()] };
  const finalStats = couplingStats([final as SimStep]);
  steps.push({
    title: hld ? `Design complete: ${def.name}` : `All fixed: ${def.name}`,
    narrative: hld
      ? `From the simple setup to **${final.nodes.filter((n) => n.data.kind !== "group").length} boxes**, each one added for a reason you can say out loud. Press **A** to replay the simple version, or leave this mode to run the final design.`
      : `Tangle score **${startStats.score} → ${finalStats.score}**, hard-coded links **${startStats.hardWired} → ${finalStats.hardWired}**. Press **A** to replay the old design, or leave this mode to run the new one.`,
    insight: def.guide?.useWhen[0] ?? def.intent,
    codeTag: moves[moves.length - 1].code,
    nodes: final.nodes,
    edges: final.edges,
    // Light the whole finished design rather than dimming everything.
    active: final.nodes.map((n) => n.id),
    heap: heapOf(final.nodes, final.edges, prevScore),
  });

  return applyAutoLayout(steps.map((step) => ({ ...step, nodes: cleanGroups(step.nodes) })), direction);
}
