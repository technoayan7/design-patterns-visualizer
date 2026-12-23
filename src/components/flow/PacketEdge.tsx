import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { BaseEdge, EdgeLabelRenderer, Position, type EdgeProps } from "@xyflow/react";
import { animate, cubicBezier, motion, useReducedMotion } from "framer-motion";
import { PACKET_BASE_MS, ink } from "../../lib/theme";
import { curve, labelBox, pointOn, toSvgPath, type Point } from "../../patterns/route";
import type { Side } from "../../patterns/types";
import { useStage, type PacketData, type PacketFlowEdge } from "./flowTypes";

const CHAR_W = 7.3;
/** How far a packet's label may reach over a box: as far as its icon, never its name. */
const LABEL_REACH = 40;
const SIDE: Record<Position, Side> = { [Position.Left]: "l", [Position.Right]: "r", [Position.Top]: "t", [Position.Bottom]: "b" };
/** Dash patterns, and how far one loop of the animation moves them: a whole number of dashes, or the line jumps. */
const DASH = { inherit: ["7 5", 24], compose: ["2 5", 21], chaos: ["6 5", 22], call: ["6 6", 24] } as const;
/** Space between the small lights on a line. */
const LIGHTS_GAP = 34;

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

/** Slow start, fast middle, soft landing. The same everywhere, so every light feels like the same light. */
const ease = cubicBezier(0.5, 0, 0.2, 1);
/** The tail is where the light was a moment ago, so it grows with its speed. */
const TAIL_TIME = 0.24;
/** Three strokes on top of each other: long and thin, to short and thick. */
const TAIL = [
  { share: 1, width: 2.5, opacity: 0.35 },
  { share: 0.62, width: 5, opacity: 0.45 },
  { share: 0.3, width: 7.5, opacity: 0.7 },
] as const;

/**
 * A light with a tail and a label that travels along the line. The line is measured on every frame,
 * so a box that is dragged on the way keeps the light on its line.
 */
function PacketOrb({ edgeId, path, packet, duration, sides }: OrbProps) {
  const measureRef = useRef<SVGPathElement>(null);
  const tailRef = useRef<SVGGElement>(null);
  const orbRef = useRef<SVGGElement>(null);
  const labelRef = useRef<SVGGElement>(null);
  const still = useReducedMotion();
  const [arrival, setArrival] = useState<Point | null>(null);
  const glowId = `light-${edgeId}`;
  const labelWidth = packet.label.length * CHAR_W + 18;
  // The animation restarts only for a new packet (key); read the rest through a ref.
  const latest = useRef({ reverse: packet.reverse, duration, delay: packet.delay, labelWidth, sides, still });
  useEffect(() => {
    latest.current = { reverse: packet.reverse, duration, delay: packet.delay, labelWidth, sides, still };
  });
  const [started, setStarted] = useState(packet.delay === 0);

  useEffect(() => {
    const measure = measureRef.current;
    const tail = tailRef.current;
    const orb = orbRef.current;
    const label = labelRef.current;
    if (!measure || !tail || !orb || !label) return;

    const { reverse, duration: ms, delay, labelWidth: width, sides: ends, still: calm } = latest.current;
    const place = (time: number) => {
      const now = ease(time);
      const long = now - ease(Math.max(0, time - TAIL_TIME));
      const len = measure.getTotalLength();
      const p = measure.getPointAtLength((reverse ? 1 - now : now) * len);
      orb.setAttribute("transform", `translate(${p.x} ${p.y})`);
      const spot = labelSpot(p, measure.getPointAtLength(0), measure.getPointAtLength(len), ends, width, !!reverse);
      label.setAttribute("transform", `translate(${spot.x} ${spot.y})`);
      TAIL.forEach(({ share }, i) => {
        const part = long * share;
        tail.children[i].setAttribute("stroke-dasharray", `${part} 2`);
        tail.children[i].setAttribute("stroke-dashoffset", String(reverse ? now - 1 : part - now));
      });
    };
    if (calm) {
      // No travelling: the message stands half way.
      place(0);
      const p = measure.getPointAtLength(measure.getTotalLength() / 2);
      orb.setAttribute("transform", `translate(${p.x} ${p.y})`);
      label.setAttribute("transform", `translate(${p.x} ${p.y + (reverse ? 24 : -24)})`);
      const timer = window.setTimeout(() => setStarted(true), 0);
      return () => window.clearTimeout(timer);
    }
    place(0);
    let shown = false;
    const controls = animate(0, 1, {
      duration: ms / 1000,
      delay: (delay * ms) / 1000,
      ease: "linear",
      onUpdate: (time) => {
        // Staggered packets stay hidden until their own departure.
        if (!shown) {
          shown = true;
          setStarted(true);
        }
        place(time);
      },
      onComplete: () => {
        const p = measure.getPointAtLength(reverse ? 0 : measure.getTotalLength());
        setArrival({ x: p.x, y: p.y });
      },
    });
    return () => controls.stop();
    // The parent keys this component by packet, so each packet mounts a fresh orb.
  }, []);

  return (
    <g className="pointer-events-none" style={{ visibility: started ? "visible" : "hidden" }}>
      <defs>
        {/* A ready-made glow: real blur is slow. */}
        <radialGradient id={glowId}>
          <stop offset="0" stopColor={packet.color} stopOpacity={0.95} />
          <stop offset="0.22" stopColor={packet.color} stopOpacity={0.5} />
          <stop offset="0.55" stopColor={packet.color} stopOpacity={0.14} />
          <stop offset="1" stopColor={packet.color} stopOpacity={0} />
        </radialGradient>
      </defs>
      <path ref={measureRef} d={path} fill="none" stroke="none" />
      <g ref={tailRef} style={{ opacity: arrival ? 0 : 1, transition: "opacity 200ms" }}>
        {TAIL.map(({ width, opacity }) => (
          <path key={width} d={path} fill="none" pathLength={1} stroke={packet.color} strokeWidth={width} strokeDasharray="0 2" opacity={opacity} />
        ))}
      </g>
      {/* The light goes into the box at once; its name stays a moment longer, so you can read it. */}
      <g ref={orbRef}>
        <motion.g initial={{ opacity: 1, scale: 1 }} animate={arrival ? { opacity: 0, scale: 0.3 } : { opacity: 1, scale: 1 }} transition={{ duration: 0.28 }}>
          <circle r={40} fill={`url(#${glowId})`} />
          <circle r={6.5} fill={packet.color} />
          <circle r={4} fill="#fffaf0" />
        </motion.g>
      </g>
      <motion.g initial={{ opacity: 1 }} animate={{ opacity: arrival ? 0 : 1 }} transition={{ delay: arrival ? 0.9 : 0, duration: 0.4 }}>
        <g ref={labelRef}>
          <rect
            x={-labelWidth / 2}
            y={-12}
            width={labelWidth}
            height={24}
            rx={12}
            style={{ fill: "var(--packet-label-bg)" }}
            stroke={packet.color}
            strokeOpacity={0.8}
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
        <g transform={`translate(${arrival.x} ${arrival.y})`}>
          <motion.circle r={70} fill={`url(#${glowId})`} initial={{ opacity: 0.9, scale: 0.3 }} animate={{ opacity: 0, scale: 1 }} transition={{ duration: 0.7, ease: "easeOut" }} />
          {[0, 0.13].map((delay) => (
            <motion.circle key={delay} fill="none" stroke={packet.color} initial={{ r: 4, opacity: 0.95, strokeWidth: 4 }} animate={{ r: 46, opacity: 0, strokeWidth: 0.5 }} transition={{ duration: 0.85, delay, ease: [0.1, 0.7, 0.3, 1] }} />
          ))}
        </g>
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

  const solid = data.variant === "call";
  const { active, travelled } = data;

  return (
    <>
      {/* Light around the line: wide and soft, then narrower. */}
      {active && [14, 7].map((width, i) => <path key={width} d={path} fill="none" stroke={data.color} strokeWidth={width} strokeOpacity={[0.09, 0.2][i]} />)}
      {travelled && !active && <path d={path} fill="none" stroke={data.color} strokeWidth={7} strokeOpacity={data.dim ? 0.05 : 0.12} />}
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        className={chaos ? "edge-chaos" : active && !solid ? "edge-live" : undefined}
        style={{
          stroke: data.color,
          strokeWidth: active ? 2.4 : chaos ? 1.8 : 1.5,
          strokeDasharray: solid ? undefined : dash,
          "--dash-loop": -dashLoop,
          opacity: data.dim ? (travelled ? 0.6 : 0.42) : 1,
          transition: "stroke 300ms, opacity 300ms",
        } as CSSProperties}
      />
      {/* Small lights keep every line alive that is in use, or was. */}
      {solid && (active || travelled) && (
        <path
          d={path}
          fill="none"
          stroke={active ? "#fff" : data.color}
          strokeWidth={active ? 3.6 : 3}
          strokeLinecap="round"
          strokeDasharray={`0 ${LIGHTS_GAP}`}
          strokeOpacity={active ? 0.85 : data.dim ? 0.35 : 0.75}
          className={active ? "edge-lights" : "edge-lights-slow"}
          style={{ "--dash-loop": data.packets[0]?.reverse ? LIGHTS_GAP : -LIGHTS_GAP } as CSSProperties}
        />
      )}
      {data.label && !data.active && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-none absolute whitespace-pre rounded-md border border-zinc-800 bg-[var(--canvas)] px-1.5 py-px text-center font-mono text-[11px] leading-[15px] text-zinc-400"
            style={{ transform: `translate(-50%, -50%) translate(${spot.x}px, ${spot.y}px)`, opacity: data.dim ? 0.75 : 1 }}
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
