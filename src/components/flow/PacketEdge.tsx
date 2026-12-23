import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { BaseEdge, EdgeLabelRenderer, Position, type EdgeProps } from "@xyflow/react";
import { animate, motion } from "framer-motion";
import { PACKET_BASE_MS, ink } from "../../lib/theme";
import { curve, labelBox, pointOn, toSvgPath, type Point } from "../../patterns/route";
import type { Side } from "../../patterns/types";
import { useStage, type PacketData, type PacketFlowEdge } from "./flowTypes";

const TAIL = 0.16;
const CHAR_W = 7.3;
/** How far a packet's label may reach over a box: as far as its icon, never its name. */
const LABEL_REACH = 40;
const SIDE: Record<Position, Side> = { [Position.Left]: "l", [Position.Right]: "r", [Position.Top]: "t", [Position.Bottom]: "b" };
/** Dash patterns, and how far one loop of the animation moves them: a whole number of dashes, or the line jumps. */
const DASH = { inherit: ["7 5", 24], compose: ["2 5", 21], chaos: ["6 5", 22], call: ["6 6", 24] } as const;

interface OrbProps {
  edgeId: string;
  path: string;
  packet: PacketData;
  duration: number;
  /** Sides the line leaves and enters by. */
  sides: readonly [Side, Side];
}

/** Where a packet's label goes: beside the packet, held back near both ends so it never covers the name of a box. */
function labelSpot(packet: Point, start: Point, end: Point, sides: readonly [Side, Side], width: number, reverse: boolean): Point {
  const top = sides.includes("t");
  const bottom = sides.includes("b");
  // Replies sit below the line, so they don't cover the request; a line over or under its boxes keeps labels on its outer side.
  const below = top === bottom ? reverse : bottom;
  const spot = { x: packet.x, y: packet.y + (below ? 22 : -22) };
  const limits = { x: [-Infinity, Infinity], y: [-Infinity, Infinity] };
  [start, end].forEach((box, i) => {
    if (Math.hypot(packet.x - box.x, packet.y - box.y) > width / 2 + LABEL_REACH) return;
    const inset = width / 2 - LABEL_REACH;
    if (sides[i] === "l") limits.x[1] = box.x - inset;
    if (sides[i] === "r") limits.x[0] = box.x + inset;
    if (sides[i] === "t") limits.y[1] = box.y - 16;
    if (sides[i] === "b") limits.y[0] = box.y + 16;
  });
  const hold = (value: number, [low, high]: number[]) => (low > high ? (low + high) / 2 : Math.min(Math.max(value, low), high));
  return { x: hold(spot.x, limits.x), y: hold(spot.y, limits.y) };
}

/**
 * A glowing orb + comet tail + floating label that rides the edge's bezier path.
 * Geometry is sampled from a hidden <path> every frame, so dragging nodes mid-flight
 * keeps the packet glued to the live curve.
 */
function PacketOrb({ edgeId, path, packet, duration, sides }: OrbProps) {
  const measureRef = useRef<SVGPathElement>(null);
  const tailRef = useRef<SVGPathElement>(null);
  const orbRef = useRef<SVGGElement>(null);
  const labelRef = useRef<SVGGElement>(null);
  const [arrival, setArrival] = useState<{ x: number; y: number } | null>(null);
  const filterId = `packet-glow-${edgeId}`;
  const labelWidth = packet.label.length * CHAR_W + 18;
  // The animation restarts only for a new packet (key); read the rest through a ref.
  const latest = useRef({ reverse: packet.reverse, duration, delay: packet.delay, labelWidth, sides });
  useEffect(() => {
    latest.current = { reverse: packet.reverse, duration, delay: packet.delay, labelWidth, sides };
  });
  const [started, setStarted] = useState(packet.delay === 0);

  useEffect(() => {
    const measure = measureRef.current;
    const tail = tailRef.current;
    const orb = orbRef.current;
    const label = labelRef.current;
    if (!measure || !tail || !orb || !label) return;

    const { reverse, duration: ms, delay, labelWidth: width, sides: ends } = latest.current;
    const place = (v: number) => {
      const len = measure.getTotalLength();
      const t = reverse ? 1 - v : v;
      const p = measure.getPointAtLength(t * len);
      orb.setAttribute("transform", `translate(${p.x} ${p.y})`);
      const spot = labelSpot(p, measure.getPointAtLength(0), measure.getPointAtLength(len), ends, width, !!reverse);
      label.setAttribute("transform", `translate(${spot.x} ${spot.y})`);
      tail.setAttribute("stroke-dashoffset", String(reverse ? v - 1 : TAIL - v));
    };
    place(0);
    let shown = false;
    const controls = animate(0, 1, {
      duration: ms / 1000,
      delay: (delay * ms) / 1000,
      ease: [0.45, 0, 0.2, 1],
      onUpdate: (v) => {
        // Staggered packets stay hidden until their own departure.
        if (!shown) {
          shown = true;
          setStarted(true);
        }
        place(v);
      },
      onComplete: () => {
        const len = measure.getTotalLength();
        const p = measure.getPointAtLength(reverse ? 0 : len);
        setArrival({ x: p.x, y: p.y });
      },
    });
    return () => controls.stop();
    // The parent keys this component by packet, so each packet mounts a fresh orb.
  }, []);

  return (
    <g className="pointer-events-none" style={{ visibility: started ? "visible" : "hidden" }}>
      <defs>
        <filter id={filterId} x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
      </defs>
      <path ref={measureRef} d={path} fill="none" stroke="none" />
      <path
        ref={tailRef}
        d={path}
        fill="none"
        pathLength={1}
        stroke={packet.color}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeDasharray={`${TAIL} 1.4`}
        strokeDashoffset={TAIL}
        opacity={arrival ? 0 : 0.9}
        style={{ transition: "opacity 300ms" }}
      />
      <motion.g initial={{ opacity: 1 }} animate={{ opacity: arrival ? 0 : 1 }} transition={{ delay: arrival ? 0.9 : 0, duration: 0.4 }}>
        <g ref={orbRef}>
          <circle r={11} fill={packet.color} opacity={0.55} filter={`url(#${filterId})`} />
          <circle r={4.5} fill="#fafafa" stroke={packet.color} strokeWidth={2} />
        </g>
        <g ref={labelRef}>
          <rect
            x={-labelWidth / 2}
            y={-12}
            width={labelWidth}
            height={24}
            rx={12}
            style={{ fill: "var(--packet-label-bg)" }}
            stroke={packet.color}
            strokeOpacity={0.7}
          />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            style={{ fill: ink(packet.color) }}
            fontFamily="'JetBrains Mono', ui-monospace, monospace"
            fontSize={12}
            fontWeight={600}
          >
            {packet.label}
          </text>
        </g>
      </motion.g>
      {arrival && (
        <motion.circle
          cx={arrival.x}
          cy={arrival.y}
          fill="none"
          stroke={packet.color}
          strokeWidth={2}
          initial={{ r: 4, opacity: 0.9 }}
          animate={{ r: 28, opacity: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
        />
      )}
    </g>
  );
}

function PacketEdgeImpl({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
}: EdgeProps<PacketFlowEdge>) {
  const { speed } = useStage();
  if (!data) return null;

  const sides = [SIDE[sourcePosition], SIDE[targetPosition]] as const;
  const line = curve({ x: sourceX, y: sourceY }, sides[0], { x: targetX, y: targetY }, sides[1], data.via);
  const path = toSvgPath(line);
  const spot = pointOn(line, data.labelAt ?? 0.5);
  const chaos = data.variant === "chaos";
  const [dash, dashLoop] = DASH[data.variant];

  return (
    <>
      {data.active && (
        <path d={path} fill="none" stroke={data.color} strokeWidth={10} strokeOpacity={0.12} strokeLinecap="round" />
      )}
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        className={chaos ? "edge-chaos" : data.active ? "edge-live" : undefined}
        style={{
          stroke: data.color,
          strokeWidth: data.active ? 2.25 : chaos ? 1.6 : 1.3,
          strokeDasharray: data.variant === "call" && !data.active ? undefined : dash,
          "--dash-loop": -dashLoop,
          opacity: data.dim ? 0.3 : 1,
          transition: "stroke 300ms, opacity 300ms",
        } as CSSProperties}
      />
      {data.label && !data.active && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-none absolute whitespace-pre rounded border border-zinc-800 bg-zinc-950/90 px-1.5 py-px text-center font-mono text-[11px] leading-[15px] text-zinc-400"
            style={{ transform: `translate(-50%, -50%) translate(${spot.x}px, ${spot.y}px)`, opacity: data.dim ? 0.55 : 1 }}
          >
            {labelBox(data.label).lines.join("\n")}
          </div>
        </EdgeLabelRenderer>
      )}
      {data.packets.map((packet, i) => (
        <PacketOrb key={packet.key} edgeId={`${id}-${i}`} path={path} packet={packet} duration={PACKET_BASE_MS / speed} sides={sides} />
      ))}
    </>
  );
}

export const PacketEdge = memo(PacketEdgeImpl);
