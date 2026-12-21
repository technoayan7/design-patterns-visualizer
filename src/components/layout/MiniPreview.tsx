import { motion } from "framer-motion";
import type { PatternPreview } from "../../patterns/types";

const VIEW = { w: 100, h: 60, pad: 7 };

/** Centres the diagram, shrinking its height if needed so no node is cut off. */
function fit(nodes: PatternPreview["nodes"]): PatternPreview["nodes"] {
  const xs = nodes.map((n) => n[0]);
  const ys = nodes.map((n) => n[1]);
  const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const scale = Math.min(1, (VIEW.h - 2 * VIEW.pad) / (Math.max(...ys) - Math.min(...ys) || 1));
  return nodes.map(([x, y]) => [x - midX + VIEW.w / 2, (y - midY) * scale + VIEW.h / 2]);
}

/** 100×60 glyph of the pattern's topology, with a packet looping along the first edge. */
export function MiniPreview({ preview, color, active }: { preview: PatternPreview; color: string; active: boolean }) {
  const [a, b] = preview.edges[0] ?? [0, 0];
  const nodes = fit(preview.nodes);
  const from = nodes[a];
  const to = nodes[b];
  return (
    <svg viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} className="h-11 w-[74px] shrink-0">
      {preview.edges.map(([s, t], i) => (
        <line
          key={i}
          x1={nodes[s][0]}
          y1={nodes[s][1]}
          x2={nodes[t][0]}
          y2={nodes[t][1]}
          style={{ stroke: active ? color : "var(--color-zinc-700)" }}
          strokeOpacity={active ? 0.6 : 1}
          strokeWidth={1.2}
        />
      ))}
      {nodes.map(([x, y], i) => (
        <rect key={i} x={x - 5} y={y - 3.5} width={10} height={7} rx={2} strokeWidth={1} style={{ fill: "var(--color-zinc-900)", stroke: active ? color : "var(--color-zinc-600)" }} />
      ))}
      {active && from && to && (
        <motion.circle
          r={2.2}
          fill={color}
          initial={{ cx: from[0], cy: from[1] }}
          animate={{ cx: [from[0], to[0]], cy: [from[1], to[1]], opacity: [0, 1, 0] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
    </svg>
  );
}
