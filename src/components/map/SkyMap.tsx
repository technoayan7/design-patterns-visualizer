import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { ReactFlow, ReactFlowProvider, ViewportPortal, useReactFlow, useViewportStore, type Rect } from "@xyflow/react";
import { useReducedMotion } from "framer-motion";
import { RotateCw } from "lucide-react";
import { CATEGORY_META, withAlpha } from "../../lib/theme";
import { NIGHT_LINE } from "../../lib/night";
import { LESSONS, lessonInfo } from "../../patterns/catalog";
import type { LessonInfo, PatternId } from "../../patterns/types";
import { Comet } from "../night/Comet";
import { Stars } from "../night/Stars";
import { CELL, LEVELS, LINKS, NEIGHBOURS, type MapLayout } from "./layout";

/** Below this zoom, names are too small to read, so only the important ones are shown. */
const READABLE = 0.62;
const FLY_MS = 900;
const NOTHING: readonly string[] = [];

export interface Star {
  /** 1 = learned today, 0 = time to review, `null` = not learned yet. */
  strength: number | null;
  /** Its number on the chosen path. */
  number?: number;
  /** The next lesson of the path. */
  next?: boolean;
  /** Learned since the last visit: lights up in front of you. */
  fresh?: boolean;
}

interface Props {
  layout: MapLayout;
  stars: Record<PatternId, Star>;
  /** Lessons of the chosen path, in order. */
  path: readonly PatternId[];
  selected: PatternId | null;
  hovered: PatternId | null;
  onHover: (id: PatternId | null) => void;
  onSelect: (id: PatternId | null) => void;
}

/** Well connected lessons are bigger. */
const sizeOf = (id: PatternId) => 26 + Math.min(NEIGHBOURS[id].size, 10) * 2.6;

/** A line with a small bend, so lines between the same rows don't hide each other. */
function curve(a: { x: number; y: number }, b: { x: number; y: number }, bend = 0.09) {
  const [mx, my] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
  return `M${a.x},${a.y} Q${mx - (b.y - a.y) * bend},${my + (b.x - a.x) * bend} ${b.x},${b.y}`;
}

function StarButton({ lesson, star, x, y, look, nameSize, onHover, onSelect }: { lesson: LessonInfo; star: Star; x: number; y: number; look: "normal" | "strong" | "faint"; nameSize: number | null } & Pick<Props, "onHover" | "onSelect">) {
  const { color } = CATEGORY_META[lesson.category];
  const size = sizeOf(lesson.id);
  const { strength, number, next, fresh } = star;
  const lit = strength !== null;
  const due = strength === 0;
  // A light that is almost out is still a light: it never gets as dark as a lesson you don't know.
  const glow = lit ? 0.3 + 0.7 * strength : 0;
  const state = !lit ? "not learned yet" : due ? "time to review" : "learned";
  return (
    <button
      type="button"
      data-star={lesson.id}
      data-state={!lit ? "off" : due ? "due" : "lit"}
      aria-label={`${lesson.name}, ${state}${number ? `, number ${number} on your path` : ""}`}
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(lesson.id)}
      onPointerLeave={() => onHover(null)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(lesson.id);
      }}
      className={`group pointer-events-auto absolute flex cursor-pointer flex-col items-center rounded-2xl outline-offset-2 transition-opacity duration-300 ${look === "faint" ? "opacity-25" : ""}`}
      style={{ width: CELL.w - 28, minHeight: 74, left: x - (CELL.w - 28) / 2, top: y - 26 }}
    >
      <span className="relative grid h-[52px] place-items-center">
        <span
          aria-hidden
          className="absolute rounded-full transition-transform duration-300 group-hover:scale-125"
          style={{ width: size * (lit ? 3.6 : 2), height: size * (lit ? 3.6 : 2), opacity: lit ? glow : look === "strong" ? 0.75 : 0.4, background: `radial-gradient(circle, ${withAlpha(color, 0.7)}, ${withAlpha(color, 0.18)} 42%, transparent 70%)` }}
        />
        {next && <span aria-hidden className="star-next absolute rounded-full border-2" style={{ width: size + 12, height: size + 12, borderColor: color }} />}
        {fresh && lit && <span aria-hidden className="star-burst absolute rounded-full border-2" style={{ width: size, height: size, borderColor: color }} />}
        <span
          className="relative grid place-items-center rounded-full border-2 text-[15px] font-bold tabular-nums transition-transform duration-200 group-hover:scale-115"
          style={
            {
              width: size,
              height: size,
              borderColor: due ? color : lit ? "transparent" : withAlpha(color, number || look === "strong" ? 0.95 : 0.55),
              borderStyle: due ? "dashed" : "solid",
              background: lit && !due ? `radial-gradient(circle at 35% 30%, #fff, ${color} ${Math.round(30 + 40 * strength)}%, color-mix(in oklab, ${color} ${Math.round(45 + 55 * strength)}%, var(--canvas)))` : due ? `color-mix(in oklab, ${color} 22%, var(--canvas))` : `color-mix(in oklab, ${color} 13%, var(--canvas))`,
              color: lit && !due && strength > 0.35 ? "#0b0b0f" : "var(--color-zinc-100)",
            } as CSSProperties
          }
        >
          {number ?? (due ? <RotateCw size={15} aria-hidden /> : null)}
        </span>
      </span>
      <span
        aria-hidden
        className={`max-w-full text-balance text-center leading-[1.15] transition-opacity duration-200 ${lit || number || look === "strong" ? "font-semibold text-zinc-100" : "font-medium text-zinc-300"} ${nameSize ? "" : "opacity-0"}`}
        style={{ fontSize: nameSize ?? 14, textShadow: "0 0 4px var(--canvas), 0 0 4px var(--canvas), 0 0 6px var(--canvas)" }}
      >
        {lesson.name}
      </span>
    </button>
  );
}

function Sky({ layout, stars, path, selected, hovered, onHover, onSelect }: Props) {
  const reduceMotion = useReducedMotion();
  const { fitBounds } = useReactFlow();
  const box = useRef<HTMLDivElement>(null);
  const readable = useViewportStore((s) => s.transform[2] >= READABLE);
  const zoom = useViewportStore((s) => Math.round(s.transform[2] * 20) / 20);

  /** The whole map, or the picked lesson with everything it's linked to. */
  const target = useMemo((): Rect => {
    if (!selected) return { x: 0, y: -44, width: layout.width, height: layout.height + 88 };
    const spots = [selected, ...NEIGHBOURS[selected]].map((id) => layout.at[id]);
    const [xs, ys] = [spots.map((s) => s.x), spots.map((s) => s.y)];
    const [left, top] = [Math.min(...xs) - CELL.w / 2, Math.min(...ys) - 36];
    return { x: left, y: top, width: Math.max(...xs) + CELL.w / 2 - left, height: Math.max(...ys) + 56 - top };
  }, [selected, layout]);
  const wanted = useRef(target);
  const flown = useRef(false);
  useEffect(() => {
    wanted.current = target;
    void fitBounds(target, { padding: 0.02, duration: flown.current && !reduceMotion ? FLY_MS : 0 });
    flown.current = true;
  }, [target, fitBounds, reduceMotion]);
  useEffect(() => {
    // A second time after the first layout, and whenever the window changes.
    const observer = new ResizeObserver(() => requestAnimationFrame(() => void fitBounds(wanted.current, { padding: 0.02 })));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, [fitBounds]);

  /** Zoomed out, the few names that matter are drawn bigger. */
  const smallName = Math.min(11 / zoom, 25);

  const focus = hovered ?? selected;
  const onPath = useMemo(() => new Set(path), [path]);
  const lookOf = (id: PatternId) => {
    if (focus) return id === focus || NEIGHBOURS[focus].has(id) ? "strong" : "faint";
    return onPath.size === 0 ? "normal" : onPath.has(id) ? "strong" : "faint";
  };

  const lines = useMemo(() => LINKS.map(([a, b]) => ({ a, b, d: curve(layout.at[a], layout.at[b]) })), [layout]);
  const thread = useMemo(() => path.slice(1).map((id, i) => curve(layout.at[path[i]], layout.at[id], 0.16)), [path, layout]);
  // Small lights travel along the path, or else between lessons you know, or else here and there.
  const lights = useMemo(() => {
    if (reduceMotion) return [];
    if (path.length > 0) return [];
    const known = lines.filter(({ a, b }) => stars[a].strength !== null && stars[b].strength !== null);
    const pool = known.length > 3 ? known : lines;
    return pool.filter((_, i) => i % Math.ceil(pool.length / 9) === 0);
  }, [lines, stars, path, reduceMotion]);

  return (
    <ReactFlow
      ref={box}
      nodes={[]}
      edges={[]}
      minZoom={0.15}
      maxZoom={2}
      zoomOnDoubleClick={false}
      nodesConnectable={false}
      onPaneClick={() => onSelect(null)}
      forceColorMode="dark"
      attributionPosition="bottom-left"
      className="!bg-transparent"
      aria-label="Map of all lessons"
    >
      <Stars lit={NOTHING} color={focus ? CATEGORY_META[lessonInfo(focus).category].color : "#5b7cff"} />
      <ViewportPortal>
        {LEVELS.map((name, i) => (
          <p key={name} aria-hidden className="absolute whitespace-nowrap font-semibold text-zinc-500" style={{ left: 0, top: layout.levels[i] - 30, fontSize: 15 / Math.min(Math.max(zoom, 0.36), 1), lineHeight: 1 }}>
            {name}
          </p>
        ))}
        <svg aria-hidden className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
          {lines.map(({ a, b, d }) => {
            const strong = focus === a || focus === b;
            const known = stars[a].strength !== null && stars[b].strength !== null;
            const color = CATEGORY_META[lessonInfo(focus === b ? b : a).category].color;
            return (
              <path
                key={`${a}-${b}`}
                d={d}
                fill="none"
                stroke={strong || known ? color : NIGHT_LINE}
                strokeWidth={strong ? 2.5 : known ? 2 : 1.2}
                className="transition-opacity duration-300"
                opacity={strong ? 0.95 : focus ? 0.07 : onPath.size > 0 ? 0.1 : known ? 0.65 : 0.4}
              />
            );
          })}
          {thread.map((d, i) => {
            const color = CATEGORY_META[lessonInfo(path[i + 1]).category].color;
            return (
              <g key={`${path[i]}-${path[i + 1]}`} className="transition-opacity duration-300" opacity={focus ? 0.12 : 1}>
                <path d={d} fill="none" stroke={color} strokeWidth={14} opacity={0.09} />
                <path d={d} fill="none" stroke={color} strokeWidth={7} opacity={0.2} />
                <path d={d} fill="none" stroke={color} strokeWidth={2.4} />
                <path d={d} fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" strokeDasharray="0 32" className="star-thread" opacity={0.9} />
              </g>
            );
          })}
          {!focus &&
            lights.map(({ a, b, d }, i) => (
              <Comet key={`${a}-${b}`} d={d} color={CATEGORY_META[lessonInfo(b).category].color} seconds={3.5 + (i % 4) * 0.8} delay={i * 0.7} size={0.75} />
            ))}
        </svg>
        {LESSONS.map((lesson) => {
          const star = stars[lesson.id];
          const look = lookOf(lesson.id);
          return <StarButton key={lesson.id} lesson={lesson} star={star} {...layout.at[lesson.id]} look={look} nameSize={readable ? 14 : (focus && look === "strong") || star.next ? smallName : null} onHover={onHover} onSelect={onSelect} />;
        })}
      </ViewportPortal>
    </ReactFlow>
  );
}

/** All lessons as stars, on four levels. Drag and pinch to look around. */
export const SkyMap = (props: Props) => (
  <ReactFlowProvider>
    <Sky {...props} />
  </ReactFlowProvider>
);
