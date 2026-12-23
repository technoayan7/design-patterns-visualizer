import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Pause, Play } from "lucide-react";
import { ANTI_COLOR, CATEGORY_META, SOFT_SPRING } from "../../lib/theme";
import { estimateSize } from "../../patterns/layout";
import { buildRefactor } from "../../patterns/refactor";
import type { Side, SimNode } from "../../patterns/types";
import { urlShortener } from "../../patterns/urlShortener";

const BOX = { w: 196, h: 84 };
const MARGIN = 12;
const STEP_MS = 4200;
const ACCENT = CATEGORY_META[urlShortener.category].color;

const centerOf = (n: SimNode) => {
  const { w, h } = estimateSize(n);
  return { x: n.x + w / 2, y: n.y + h / 2 };
};

function portOf(n: SimNode, side: Side) {
  const c = centerOf(n);
  if (side === "l" || side === "r") return { x: c.x + (side === "r" ? BOX.w / 2 : -BOX.w / 2), y: c.y };
  return { x: c.x, y: c.y + (side === "b" ? BOX.h / 2 : -BOX.h / 2) };
}

function growthSteps() {
  // The last step only sums up, so the picture ends on the last real move.
  const [naive, ...moves] = buildRefactor(urlShortener).slice(0, -1);
  const intro = {
    title: "A URL shortener, built the simple way",
    narrative: "One database does everything, so a single popular link can take the whole site down.",
  };
  return [{ ...naive, ...intro }, ...moves];
}

/** The URL shortener's own "Scale it up" steps, drawn small: one naive setup growing into a system. This is the one lesson that downloads with the home page. */
export function GrowingSystem() {
  const steps = useMemo(() => growthSteps(), []);
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(reduceMotion ? steps.length - 1 : 0);
  const [playing, setPlaying] = useState(!reduceMotion);

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setIndex((i) => (i + 1) % steps.length), STEP_MS);
    return () => window.clearInterval(t);
  }, [playing, steps.length]);

  const viewBox = useMemo(() => {
    const centers = steps.flatMap((s) => s.nodes.map(centerOf));
    const x0 = Math.min(...centers.map((c) => c.x)) - BOX.w / 2 - MARGIN;
    const y0 = Math.min(...centers.map((c) => c.y)) - BOX.h / 2 - MARGIN;
    const x1 = Math.max(...centers.map((c) => c.x)) + BOX.w / 2 + MARGIN;
    const y1 = Math.max(...centers.map((c) => c.y)) + BOX.h / 2 + MARGIN;
    return `${x0} ${y0} ${x1 - x0} ${y1 - y0}`;
  }, [steps]);

  const step = steps[index];
  const byId = new Map(step.nodes.map((n) => [n.id, n]));

  return (
    <figure className="m-0">
      <svg viewBox={viewBox} className="w-full" role="img" aria-label={`URL shortener, stage ${index + 1} of ${steps.length}: ${step.title}`}>
        <AnimatePresence>
          {step.edges.map((e) => {
            const from = portOf(byId.get(e.source)!, e.sh);
            const to = portOf(byId.get(e.target)!, e.th);
            const mid = (from.x + to.x) / 2;
            const color = e.variant === "chaos" ? ANTI_COLOR : "var(--color-zinc-600)";
            const d = `M${from.x},${from.y} C${mid},${from.y} ${mid},${to.y} ${to.x},${to.y}`;
            return (
              <motion.g key={e.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
                <path d={d} fill="none" strokeWidth={2.5} style={{ stroke: color }} />
                {playing && (
                  <circle r={6} fill={e.variant === "chaos" ? ANTI_COLOR : ACCENT}>
                    <animateMotion dur="1.8s" repeatCount="indefinite" path={d} />
                  </circle>
                )}
              </motion.g>
            );
          })}
        </AnimatePresence>
        <AnimatePresence>
          {step.nodes.map((n) => {
            if (n.data.kind !== "infra") return null;
            const c = centerOf(n);
            const down = n.data.status === "down";
            const fresh = index > 0 && step.active.includes(n.id);
            return (
              <motion.g key={n.id} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={SOFT_SPRING}>
                <rect
                  x={c.x - BOX.w / 2}
                  y={c.y - BOX.h / 2}
                  width={BOX.w}
                  height={BOX.h}
                  rx={16}
                  strokeWidth={fresh || down ? 3 : 2}
                  style={{ fill: "var(--color-zinc-900)", stroke: down ? ANTI_COLOR : fresh ? ACCENT : "var(--color-zinc-700)", transition: "stroke 300ms" }}
                />
                <text x={c.x} y={c.y + (down ? -2 : 8)} textAnchor="middle" fontSize={24} fontWeight={600} style={{ fill: "var(--color-zinc-100)" }}>
                  {n.data.title}
                </text>
                {down && (
                  <text x={c.x} y={c.y + 26} textAnchor="middle" fontSize={20} style={{ fill: ANTI_COLOR }}>
                    overloaded
                  </text>
                )}
              </motion.g>
            );
          })}
        </AnimatePresence>
      </svg>

      <figcaption className="mt-5 flex items-start gap-4">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "Pause the animation" : "Play the animation"}
          className="grid size-10 shrink-0 place-items-center rounded-xl border border-zinc-700 text-zinc-300 transition-colors hover:border-zinc-500 hover:text-zinc-50"
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <div className="min-h-[76px] min-w-0">
          <p className="text-[15px] font-semibold text-zinc-100">{step.title}</p>
          <p className="mt-1 text-[14px] leading-relaxed text-zinc-400">{step.narrative.replace(/[`*]/g, "")}</p>
        </div>
      </figcaption>
      <div className="mt-3 flex gap-1.5">
        {steps.map((s, i) => (
          <button
            key={s.title}
            type="button"
            aria-label={`Stage ${i + 1}: ${s.title}`}
            aria-current={i === index ? "step" : undefined}
            onClick={() => {
              setPlaying(false);
              setIndex(i);
            }}
            className="flex h-6 flex-1 items-center"
          >
            <span className="h-1 w-full rounded-full transition-colors" style={{ background: i <= index ? ACCENT : "var(--color-zinc-700)" }} />
          </button>
        ))}
      </div>
    </figure>
  );
}
