import { memo, useEffect, useRef } from "react";
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type OnNodesChange,
} from "@xyflow/react";
import { BOX, bendAround, curveOf, type Box, type Placed } from "../../lib/draw";
import { TONE_COLOR } from "../../lib/theme";
import { modeOf, useTheme } from "../../lib/themeMode";
import { ICONS } from "../flow/icons";

export type Tone = "plain" | "picked" | "right" | "extra" | "missing" | "hurt";
export type BoxNode = Node<{ box: Box; tone: Tone; onPick?: (id: string) => void }, "box">;
export type LineEdge = Edge<{ tone: Tone; arrow: boolean; bend: number; /** Sends a light along the line, or back. A new `key` sends another one. */ light?: { key: string; back: boolean } }, "line">;

export const LINE_COLOR: Record<Tone, string> = {
  plain: "var(--color-zinc-400)",
  picked: "var(--color-zinc-100)",
  right: TONE_COLOR.success,
  extra: TONE_COLOR.warning,
  missing: TONE_COLOR.danger,
  hurt: TONE_COLOR.danger,
};
const TONE_NOTE: Partial<Record<Tone, string>> = { right: "right", extra: "not in the lesson", missing: "missing in your drawing", hurt: "in trouble" };

const BoxCard = memo(function BoxCard({ id, data: { box, tone, onPick } }: NodeProps<BoxNode>) {
  const Icon = ICONS[box.icon];
  const color = tone === "plain" ? "var(--color-zinc-600)" : LINE_COLOR[tone];
  const inside = (
    <>
      <Icon size={18} className="shrink-0 text-zinc-300" aria-hidden />
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold text-zinc-50">{box.title}</span>
        <span className="block truncate text-[12.5px] text-zinc-400">{box.caption}</span>
      </span>
      {TONE_NOTE[tone] && <span className="sr-only">, {TONE_NOTE[tone]}</span>}
    </>
  );
  const look = `flex items-center gap-2.5 rounded-xl border-2 bg-zinc-900 px-3 text-left transition-colors ${tone === "hurt" ? "box-hurt" : ""}`;
  const style = { width: BOX.w, height: BOX.h, borderColor: color, borderStyle: tone === "missing" ? "dashed" : "solid" };
  return (
    <>
      {onPick ? (
        <button type="button" aria-pressed={tone === "picked"} onClick={() => onPick(id)} className={look} style={style}>
          {inside}
        </button>
      ) : (
        <div className={look} style={style}>
          {inside}
        </div>
      )}
      {/* Lines run between the middles of two boxes, behind them. */}
      {(["source", "target"] as const).map((type) => (
        <Handle key={type} type={type} position={Position.Top} isConnectable={false} style={{ top: "50%", left: "50%", opacity: 0, pointerEvents: "none" }} />
      ))}
    </>
  );
});

/** Where a line from the middle of a box towards (x, y) leaves the box. */
function border(cx: number, cy: number, x: number, y: number) {
  const dx = x - cx;
  const dy = y - cy;
  const scale = Math.min(1, (BOX.w / 2 + 4) / Math.max(Math.abs(dx), 0.01), (BOX.h / 2 + 4) / Math.max(Math.abs(dy), 0.01));
  return { x: cx + dx * scale, y: cy + dy * scale };
}

const BoxLine = memo(function BoxLine({ id, sourceX, sourceY, targetX, targetY, label, data }: EdgeProps<LineEdge>) {
  const { mid, control } = curveOf({ x: sourceX, y: sourceY }, { x: targetX, y: targetY }, data?.bend ?? 0);
  const from = border(sourceX, sourceY, control.x, control.y);
  const to = border(targetX, targetY, control.x, control.y);
  const color = LINE_COLOR[data?.tone ?? "plain"];
  const path = `M${from.x},${from.y}Q${control.x},${control.y} ${to.x},${to.y}`;
  const angle = (Math.atan2(to.y - control.y, to.x - control.x) * 180) / Math.PI;
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        style={{ stroke: color, strokeWidth: 2, strokeDasharray: data?.tone === "missing" ? "6 5" : undefined }}
      />
      {data?.arrow && <path d="M-9,-5L0,0L-9,5Z" transform={`translate(${to.x},${to.y}) rotate(${angle})`} fill={color} />}
      {data?.light && <circle key={data.light.key} r={7} fill={LINE_COLOR.right} className="line-light" style={{ offsetPath: `path("${path}")`, animationDirection: data.light.back ? "reverse" : "normal" }} />}
      {label && (
        <EdgeLabelRenderer>
          <span
            className="pointer-events-none absolute whitespace-nowrap rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[12px] text-zinc-300"
            style={{ transform: `translate(-50%, -50%) translate(${mid.x}px, ${mid.y}px)` }}
          >
            {label}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

const nodeTypes = { box: BoxCard };
const edgeTypes = { line: BoxLine };

interface CanvasProps {
  nodes: BoxNode[];
  edges: LineEdge[];
  label: string;
  empty?: string;
  onMove?: (id: string, x: number, y: number) => void;
  className?: string;
}

function Board({ nodes, edges, label, empty, onMove, className = "h-[460px] sm:h-[560px]" }: CanvasProps) {
  const { theme } = useTheme();
  const { fitView } = useReactFlow();
  const wrap = useRef<HTMLDivElement>(null);
  const fit = useRef(() => {});
  useEffect(() => {
    fit.current = () => void fitView({ padding: "22px", maxZoom: 1, duration: 250 });
  }, [fitView]);

  // Fit again when boxes come or go. They are measured first; the next frame knows their size.
  const shown = nodes.map((n) => n.id).join();
  useEffect(() => {
    if (!shown) return;
    const frame = requestAnimationFrame(() => fit.current());
    return () => cancelAnimationFrame(frame);
  }, [shown]);
  useEffect(() => {
    const observer = new ResizeObserver(() => fit.current());
    if (wrap.current) observer.observe(wrap.current);
    return () => observer.disconnect();
  }, []);

  const onNodesChange: OnNodesChange<BoxNode> = (changes) => {
    for (const c of changes) if (c.type === "position" && c.position) onMove?.(c.id, c.position.x, c.position.y);
  };
  return (
    <div ref={wrap} className={`relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 ${className}`}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={() => fit.current()}
        nodesDraggable={!!onMove}
        nodeDragThreshold={5}
        nodesFocusable={false}
        edgesFocusable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnDrag={false}
        zoomOnScroll={false}
        zoomOnPinch={false}
        zoomOnDoubleClick={false}
        preventScrolling={false}
        minZoom={0.2}
        forceColorMode={modeOf(theme)}
        className="!bg-transparent"
        aria-label={label}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} color="var(--color-zinc-700)" />
      </ReactFlow>
      {empty && nodes.length === 0 && <p className="pointer-events-none absolute inset-0 grid place-items-center px-8 text-center text-[16px] text-zinc-400">{empty}</p>}
    </div>
  );
}

/** The canvas. It always shows everything, so there is no need to pan or zoom. */
export const Canvas = (props: CanvasProps) => (
  <ReactFlowProvider>
    <Board {...props} />
  </ReactFlowProvider>
);

export const boxNode = ({ id, x, y }: Placed, box: Box, tone: Tone, onPick?: (id: string) => void): BoxNode => ({
  id,
  type: "box",
  position: { x, y },
  width: BOX.w,
  height: BOX.h,
  measured: { width: BOX.w, height: BOX.h },
  data: { box, tone, onPick },
});

/** A line between two placed boxes, bent around the ones in its way. */
export function lineEdge(id: string, source: string, target: string, spots: readonly Placed[], data: { tone: Tone; arrow?: boolean; light?: { key: string; back: boolean } }, label?: string): LineEdge {
  const [a, b] = [source, target].map((end) => spots.find((p) => p.id === end));
  return { id, type: "line", source, target, label, data: { arrow: false, ...data, bend: a && b ? bendAround(a, b, spots) : 0 } };
}
