import { graphlib, layout } from "@dagrejs/dagre";
import type { Side, SimNode, SimStep } from "./types";

const UML_W = 244;
export const INFRA_W = 196;
const GROUP_PAD = 18;
const GROUP_HEAD = 30;
/** Stack (2.5D layers) geometry, shared with StackNode. */
export const STACK = { w: 380, head: 46, plane: 112, packed: 16, exploded: 50 } as const;

export function stackGap(spread: number): number {
  return STACK.packed + (STACK.exploded - STACK.packed) * Math.max(0, Math.min(1, spread));
}
const RANK_SEP = 110;
const NODE_SEP = 46;

export function estimateSize(node: SimNode): { w: number; h: number } {
  const d = node.data;
  if (d.kind === "group") return { w: d.width ?? 0, h: d.height ?? 0 };
  if (d.kind === "stack") return { w: STACK.w, h: STACK.head + STACK.plane + Math.max(0, d.layers.length - 1) * stackGap(d.spread) + 12 };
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
  // Groups can nest (cluster → node → pod), so a member may itself be a group.
  const groupIds = new Set(parents.values());
  for (const [member, group] of parents) {
    if (!sizes.has(member) && !groupIds.has(member)) continue;
    if (!g.hasNode(group)) g.setNode(group, { paddingTop: GROUP_HEAD });
    if (!g.hasNode(member)) g.setNode(member, { paddingTop: GROUP_HEAD });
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
 * so the box stays put while members come and go. Groups may contain groups: inner boxes
 * are sized first and the outer box wraps them.
 */
export function fitGroups(steps: SimStep[]): SimStep[] {
  type Rect = { x0: number; y0: number; x1: number; y1: number };
  const grow = (a: Rect | undefined, b: Rect): Rect =>
    a ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : b;

  const boxes = new Map<string, Rect>();
  const members = new Map<string, Set<string>>();
  for (const step of steps) {
    for (const n of step.nodes) {
      if (n.data.kind === "group") {
        members.set(n.id, new Set([...(members.get(n.id) ?? []), ...n.data.members]));
        continue;
      }
      const { w, h } = estimateSize(n);
      boxes.set(n.id, grow(boxes.get(n.id), { x0: n.x, y0: n.y, x1: n.x + w, y1: n.y + h }));
    }
  }
  if (members.size === 0) return steps;

  const groupRects = new Map<string, Rect>();
  const resolve = (id: string, path: Set<string>): Rect | undefined => {
    if (groupRects.has(id)) return groupRects.get(id);
    if (path.has(id)) return undefined; // a cycle: ignore rather than loop forever
    path.add(id);
    let inner: Rect | undefined;
    for (const m of members.get(id) ?? []) {
      const r = members.has(m) ? resolve(m, path) : boxes.get(m);
      if (r) inner = grow(inner, r);
    }
    path.delete(id);
    if (!inner) return undefined;
    const rect = { x0: inner.x0 - GROUP_PAD, y0: inner.y0 - GROUP_PAD - GROUP_HEAD, x1: inner.x1 + GROUP_PAD, y1: inner.y1 + GROUP_PAD };
    groupRects.set(id, rect);
    return rect;
  };
  for (const id of members.keys()) resolve(id, new Set());

  return steps.map((step) => ({
    ...step,
    nodes: step.nodes.map((node) => {
      const r = groupRects.get(node.id);
      if (!r || node.data.kind !== "group") return node;
      return {
        ...node,
        x: Math.round(r.x0),
        y: Math.round(r.y0),
        data: { ...node.data, width: Math.round(r.x1 - r.x0), height: Math.round(r.y1 - r.y0) },
      };
    }),
  }));
}
