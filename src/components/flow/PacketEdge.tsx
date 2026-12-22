import { memo, useEffect, useRef, useState } from "react";
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from "@xyflow/react";
import { animate, motion } from "framer-motion";
import { PACKET_BASE_MS, ink } from "../../lib/theme";
import { useStage, type PacketData, type PacketFlowEdge } from "./flowTypes";

const TAIL = 0.16;
const CHAR_W = 7.3;

interface OrbProps {
  edgeId: string;
  path: string;
  packet: PacketData;
  duration: number;
}

/**
 * A glowing orb + comet tail + floating label that rides the edge's bezier path.
 * Geometry is sampled from a hidden <path> every frame, so dragging nodes mid-flight
 * keeps the packet glued to the live curve.
 */
function PacketOrb({ edgeId, path, packet, duration }: OrbProps) {
  const measureRef = useRef<SVGPathElement>(null);
  const tailRef = useRef<SVGPathElement>(null);
  const orbRef = useRef<SVGGElement>(null);
  const [arrival, setArrival] = useState<{ x: number; y: number } | null>(null);
  const filterId = `packet-glow-${edgeId}`;
  const labelWidth = packet.label.length * CHAR_W + 18;
  // The animation restarts only for a new packet (key); read the rest through a ref.
  const latest = useRef({ reverse: packet.reverse, duration, delay: packet.delay });
  useEffect(() => {
    latest.current = { reverse: packet.reverse, duration, delay: packet.delay };
  });
  const [started, setStarted] = useState(packet.delay === 0);

  useEffect(() => {
    const measure = measureRef.current;
    const tail = tailRef.current;
    const orb = orbRef.current;
    if (!measure || !tail || !orb) return;

    const { reverse, duration: ms, delay } = latest.current;
    const place = (v: number) => {
      const len = measure.getTotalLength();
      const t = reverse ? 1 - v : v;
      const p = measure.getPointAtLength(t * len);
      orb.setAttribute("transform", `translate(${p.x} ${p.y})`);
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
          <g transform="translate(0 -22)">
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
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  if (!data) return null;

  const chaos = data.variant === "chaos";
  const dash =
    data.variant === "inherit" ? "7 5" : data.variant === "compose" ? "2 5" : chaos ? "6 5" : undefined;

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
          strokeDasharray: dash,
          opacity: data.dim ? 0.3 : 1,
          transition: "stroke 300ms, opacity 300ms",
        }}
      />
      {data.label && !data.active && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-none absolute rounded border border-zinc-800 bg-zinc-950/90 px-1.5 py-px font-mono text-[11px] text-zinc-400"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`, opacity: data.dim ? 0.55 : 1 }}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
      {data.packets.map((packet, i) => (
        <PacketOrb key={packet.key} edgeId={`${id}-${i}`} path={path} packet={packet} duration={PACKET_BASE_MS / speed} />
      ))}
    </>
  );
}

export const PacketEdge = memo(PacketEdgeImpl);
