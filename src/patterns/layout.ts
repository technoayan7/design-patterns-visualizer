import { graphlib, layout } from "@dagrejs/dagre";
import type { Side, SimNode, SimStep } from "./types";

const UML_W = 244;
const RANK_SEP = 110;
const NODE_SEP = 46;

function estimateSize(node: SimNode): { w: number; h: number } {
  const d = node.data;
  if (d.kind === "payload") {
    const n = d.layers.length;
    return { w: 168 + n * 36, h: 96 + n * 36 };
  }
  const methodRows = Math.ceil(d.methods.length / 2);
  return { w: UML_W, h: 74 + d.props.length * 18 + methodRows * 26 + (d.note ? 22 : 0) };
}

type Pos = { x: number; y: number; cx: number; cy: number };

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
  const g = new graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: "LR", ranksep: RANK_SEP, nodesep: NODE_SEP, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));

  const sizes = new Map<string, { w: number; h: number }>();
  for (const step of steps) {
    for (const node of step.nodes) {
      const size = estimateSize(node);
      const prev = sizes.get(node.id);
      sizes.set(node.id, prev ? { w: Math.max(prev.w, size.w), h: Math.max(prev.h, size.h) } : size);
    }
  }
  for (const [id, { w, h }] of sizes) g.setNode(id, { width: w, height: h });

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

  return steps.map((step) => ({
    ...step,
    nodes: step.nodes.map((node) => {
      const p = pos.get(node.id);
      return p ? { ...node, x: p.x, y: p.y } : node;
    }),
    edges: step.edges.map((edge) => ({ ...edge, ...handles(edge.source, edge.target) })),
  }));
}
