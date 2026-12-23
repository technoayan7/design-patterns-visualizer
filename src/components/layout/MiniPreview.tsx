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

interface Props {
  preview: PatternPreview;
  color: string;
  /** Coloured, with small lights on its lines. */
  active: boolean;
  /** Coloured even when it isn't active. */
  tinted?: boolean;
  className?: string;
}

/** 100×60 glyph of the pattern's topology. */
export function MiniPreview({ preview, color, active, tinted = active, className = "h-11 w-[74px]" }: Props) {
  const nodes = fit(preview.nodes);
  return (
    <svg viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} className={`shrink-0 ${className}`}>
      {tinted && nodes.map(([x, y], i) => <rect key={i} x={x - 8} y={y - 6.5} width={16} height={13} rx={5} fill={color} opacity={0.16} />)}
      {preview.edges.map(([s, t], i) => (
        <line
          key={i}
          x1={nodes[s][0]}
          y1={nodes[s][1]}
          x2={nodes[t][0]}
          y2={nodes[t][1]}
          style={{ stroke: tinted ? color : "var(--color-zinc-700)" }}
          strokeOpacity={tinted ? 0.6 : 1}
          strokeWidth={1.2}
        />
      ))}
      {nodes.map(([x, y], i) => (
        <rect key={i} x={x - 5} y={y - 3.5} width={10} height={7} rx={2.4} strokeWidth={1} style={{ fill: tinted ? `color-mix(in srgb, ${color} 28%, var(--color-zinc-900))` : "var(--color-zinc-900)", stroke: tinted ? color : "var(--color-zinc-600)" }} />
      ))}
      {/* Lights set off one after the other, one on every line. */}
      {active &&
        preview.edges.map(([s, t], i) => (
          <g key={i} className="mini-light" style={{ animationDelay: `${i * 0.3}s`, offsetPath: `path("M${nodes[s].join(" ")}L${nodes[t].join(" ")}")` }}>
            <circle r={7} fill={color} opacity={0.2} />
            <circle r={4} fill={color} opacity={0.45} />
            <circle r={1.8} fill="#fff" />
          </g>
        ))}
    </svg>
  );
}
