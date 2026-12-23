import { memo, useEffect, useRef } from "react";
import {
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
import { NIGHT_PLATE, partColor } from "../../lib/night";
import { TONE_COLOR } from "../../lib/theme";
import { Comet } from "../night/Comet";
import { Machine } from "../night/Machine";
import { Night } from "../night/Night";
import { Stars } from "../night/Stars";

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
/** How long a light needs for one line. */
const LIGHT_SECONDS = 0.6;
const TONE_NOTE: Partial<Record<Tone, string>> = { right: "right", extra: "not in the lesson", missing: "missing in your drawing", hurt: "in trouble" };

const BoxCard = memo(function BoxCard({ id, data: { box, tone, onPick } }: NodeProps<BoxNode>) {
  const own = partColor(box.icon);
  const color = tone === "plain" ? own : LINE_COLOR[tone];
  const lit = tone === "right" || tone === "picked";
  const inside = (
    <>
      <Machine icon={box.icon} color={tone === "right" ? color : own} on={lit} size={32} />
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold text-zinc-50">{box.title}</span>
        <span className="block truncate text-[12.5px] text-zinc-400">{box.caption}</span>
      </span>
      {TONE_NOTE[tone] && <span className="sr-only">, {TONE_NOTE[tone]}</span>}
    </>
  );
  const look = `flex items-center gap-2.5 rounded-xl border-[1.5px] px-3 text-left transition-[border-color,box-shadow] duration-300 ${tone === "hurt" ? "box-hurt" : ""}`;
  const mix = (share: number) => `color-mix(in srgb, ${color} ${share}%, transparent)`;
  const style = {
    width: BOX.w,
    height: BOX.h,
    borderColor: tone === "plain" ? mix(45) : color,
    borderStyle: tone === "missing" ? "dashed" : "solid",
    background: `linear-gradient(180deg, ${mix(lit ? 26 : 13)}, ${mix(3)}), ${NIGHT_PLATE}`,
    boxShadow: lit ? `0 0 0 4px ${mix(12)}, 0 0 26px ${mix(45)}` : undefined,
  };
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
  const lit = data?.tone === "right" || !!data?.light;
  const angle = (Math.atan2(to.y - control.y, to.x - control.x) * 180) / Math.PI;
  return (
    <>
      {lit && [12, 6].map((width, i) => <path key={width} d={path} fill="none" stroke={color} strokeWidth={width} strokeOpacity={[0.1, 0.2][i]} />)}
      <BaseEdge
        id={id}
        path={path}
        style={{ stroke: color, strokeWidth: 2, strokeDasharray: data?.tone === "missing" ? "6 5" : undefined }}
      />
      {data?.arrow && <path d="M-9,-5L0,0L-9,5Z" transform={`translate(${to.x},${to.y}) rotate(${angle})`} fill={color} />}
      {data?.light && (
        <g key={data.light.key}>
          <Comet d={path} color={LINE_COLOR.right} seconds={LIGHT_SECONDS} back={data.light.back} tail={0.4} once />
          <circle {...(data.light.back ? { cx: from.x, cy: from.y } : { cx: to.x, cy: to.y })} r={34} fill="none" stroke={LINE_COLOR.right} className="ripple" style={{ animationDelay: `${LIGHT_SECONDS}s` }} />
        </g>
      )}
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
  const { fitView } = useReactFlow();
  const lit = nodes.filter((n) => n.data.tone === "right" || n.data.tone === "hurt").map((n) => n.id);
  const light = nodes.some((n) => n.data.tone === "hurt") ? TONE_COLOR.danger : "#5b7cff";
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
    <Night ref={wrap} className={`relative overflow-hidden rounded-2xl border border-zinc-700 ${className}`}>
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
        forceColorMode="dark"
        className="!bg-transparent"
        aria-label={label}
      >
        <Stars lit={lit} color={light} />
      </ReactFlow>
      {empty && nodes.length === 0 && <p className="pointer-events-none absolute inset-0 grid place-items-center px-8 text-center text-[16px] text-zinc-400">{empty}</p>}
    </Night>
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
