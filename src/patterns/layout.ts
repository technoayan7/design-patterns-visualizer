import { graphlib, layout } from "@dagrejs/dagre";
import type { Side, SimNode, SimStep } from "./types";

const UML_W = 244;
export const INFRA_W = 196;
const GROUP_PAD = 18;
const GROUP_HEAD = 30;
const RANK_SEP = 110;
const NODE_SEP = 46;

export function estimateSize(node: SimNode): { w: number; h: number } {
  const d = node.data;
  if (d.kind === "group") return { w: d.width ?? 0, h: d.height ?? 0 };
  if (d.kind === "infra") return { w: INFRA_W, h: 58 + d.props.length * 18 + (d.load !== undefined ? 14 : 0) };
  if (d.kind === "payload") {
    const n = d.layers.length;
    return { w: 168 + n * 36, h: 96 + n * 36 };
  }
  const methodRows = Math.ceil(d.methods.length / 2);
  return { w: UML_W, h: 74 + d.props.length * 18 + methodRows * 26 + (d.note ? 22 : 0) };
}

type Pos = { x: number; y: number; cx: number; cy: number };

/**
 * Dagre is free to stack interchangeable nodes in any order, which can put server-3 above
 * server-1. Nodes in the same column with the same neighbours are siblings: give them the
 * same slots, but in the order they were created. Edges are re-sided afterwards, so
 * links between reordered columns may cross; that reads better than a reversed list.
 */
function orderSiblings(pos: Map<string, Pos>, sizes: Map<string, { w: number; h: number }>, g: graphlib.Graph) {
  const order = [...sizes.keys()];
  const families = new Map<string, string[]>();
  for (const id of order) {
    const p = pos.get(id);
    if (!p) continue;
    // Members of one group (partitions in a topic) are siblings by definition; otherwise
    // siblings are nodes with exactly the same neighbours (servers behind one balancer).
    const parent = g.parent(id);
    const near = parent ? "" : [...new Set((g.neighbors(id) ?? []).map(String))].sort().join(",");
    const key = `${Math.round(p.cx)}|${parent ?? ""}|${near}`;
    families.set(key, [...(families.get(key) ?? []), id]);
  }
  for (const ids of families.values()) {
    if (ids.length < 2) continue;
    const slots = ids.map((id) => pos.get(id)!.cy).sort((a, b) => a - b);
    ids.forEach((id, i) => {
      const p = pos.get(id)!;
      const h = sizes.get(id)?.h ?? 0;
      pos.set(id, { ...p, cy: slots[i], y: Math.round(slots[i] - h / 2) });
    });
  }
}

/**
 * Long pipelines (Chain of Responsibility, Saga) come out of dagre as one very wide row,
 * which fits the stage at a tiny zoom. Fold the ranks into a serpentine of rows instead.
 */
function foldLongRows(pos: Map<string, Pos>, sizes: Map<string, { w: number; h: number }>) {
  const rankXs = [...new Set([...pos.values()].map((p) => Math.round(p.cx)))].sort((a, b) => a - b);
  if (rankXs.length < 6) return;
  const all = [...pos.entries()];
  const minY = Math.min(...all.map(([, p]) => p.y));
  const maxY = Math.max(...all.map(([id, p]) => p.y + (sizes.get(id)?.h ?? 0)));
  const minX = Math.min(...all.map(([, p]) => p.x));
  const maxX = Math.max(...all.map(([id, p]) => p.x + (sizes.get(id)?.w ?? 0)));
  const height = maxY - minY;
  if ((maxX - minX) / Math.max(height, 1) < 2.6) return;

  const rows = rankXs.length >= 10 ? 3 : 2;
  const perRow = Math.ceil(rankXs.length / rows);
  const rowGap = height + 120;
  const rankIndex = new Map(rankXs.map((x, i) => [x, i]));
  for (const [id, p] of all) {
    const r = rankIndex.get(Math.round(p.cx)) ?? 0;
    const row = Math.floor(r / perRow);
    const col = row % 2 === 0 ? r % perRow : perRow - 1 - (r % perRow);
    const dx = rankXs[col] - rankXs[r];
    const dy = row * rowGap;
    pos.set(id, { x: Math.round(p.x + dx), y: Math.round(p.y + dy), cx: p.cx + dx, cy: p.cy + dy });
  }
}

/**
 * Lays out every step with one dagre pass over the union of all nodes/edges,
 * so a node keeps the same spot for the whole run (no jumping between steps).
 * Nodes are sized for their largest appearance.
 */
export function applyAutoLayout(steps: SimStep[]): SimStep[] {
  if (steps.length === 0) return steps;
  const g = new graphlib.Graph({ multigraph: true, compound: true });
  g.setGraph({ rankdir: "LR", ranksep: RANK_SEP, nodesep: NODE_SEP, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));

  const sizes = new Map<string, { w: number; h: number }>();
  const parents = new Map<string, string>();
  for (const step of steps) {
    for (const node of step.nodes) {
      if (node.data.kind === "group") {
        for (const m of node.data.members) parents.set(m, node.id);
        continue;
      }
      const size = estimateSize(node);
      const prev = sizes.get(node.id);
      sizes.set(node.id, prev ? { w: Math.max(prev.w, size.w), h: Math.max(prev.h, size.h) } : size);
    }
  }
  for (const [id, { w, h }] of sizes) g.setNode(id, { width: w, height: h });
  // Members of a group are laid out together (dagre compound nodes); the group box itself
  // is sized afterwards by fitGroups, so it never takes part in ranking.
  for (const [member, group] of parents) {
    if (!sizes.has(member)) continue;
    if (!g.hasNode(group)) g.setNode(group, { paddingTop: GROUP_HEAD });
    g.setParent(member, group);
  }

  const seen = new Set<string>();
  for (const step of steps) {
    for (const edge of step.edges) {
      if (seen.has(edge.id) || !sizes.has(edge.source) || !sizes.has(edge.target)) continue;
      seen.add(edge.id);
      g.setEdge(edge.source, edge.target, {}, edge.id);
    }
  }
  layout(g);

  const pos = new Map<string, Pos>();
  for (const id of sizes.keys()) {
    const n = g.node(id) as { x: number; y: number; width: number; height: number };
    pos.set(id, { x: Math.round(n.x - n.width / 2), y: Math.round(n.y - n.height / 2), cx: n.x, cy: n.y });
  }

  orderSiblings(pos, sizes, g);
  foldLongRows(pos, sizes);

  const handles = (source: string, target: string): { sh: Side; th: Side } => {
    const a = pos.get(source);
    const b = pos.get(target);
    if (!a || !b) return { sh: "r", th: "l" };
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    if (Math.abs(dx) >= Math.abs(dy) * 0.6) return dx >= 0 ? { sh: "r", th: "l" } : { sh: "l", th: "r" };
    return dy >= 0 ? { sh: "b", th: "t" } : { sh: "t", th: "b" };
  };

  return fitGroups(
    steps.map((step) => ({
      ...step,
      nodes: step.nodes.map((node) => {
        const p = pos.get(node.id);
        return p ? { ...node, x: p.x, y: p.y } : node;
      }),
      edges: step.edges.map((edge) => ({ ...edge, ...handles(edge.source, edge.target) })),
    })),
  );
}

/**
 * Sizes and places every group box around its members' largest appearance across the run,
 * so the box stays put while members come and go.
 */
export function fitGroups(steps: SimStep[]): SimStep[] {
  const bounds = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
  for (const step of steps) {
    const byId = new Map(step.nodes.map((n) => [n.id, n]));
    for (const node of step.nodes) {
      if (node.data.kind !== "group") continue;
      for (const id of node.data.members) {
        const m = byId.get(id);
        if (!m || m.data.kind === "group") continue;
        const { w, h } = estimateSize(m);
        const b = bounds.get(node.id) ?? { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        bounds.set(node.id, { x0: Math.min(b.x0, m.x), y0: Math.min(b.y0, m.y), x1: Math.max(b.x1, m.x + w), y1: Math.max(b.y1, m.y + h) });
      }
    }
  }
  if (bounds.size === 0) return steps;
  return steps.map((step) => ({
    ...step,
    nodes: step.nodes.map((node) => {
      const b = bounds.get(node.id);
      if (!b || node.data.kind !== "group") return node;
      return {
        ...node,
        x: Math.round(b.x0 - GROUP_PAD),
        y: Math.round(b.y0 - GROUP_PAD - GROUP_HEAD),
        data: { ...node.data, width: Math.round(b.x1 - b.x0 + GROUP_PAD * 2), height: Math.round(b.y1 - b.y0 + GROUP_PAD * 2 + GROUP_HEAD) },
      };
    }),
  }));
}
