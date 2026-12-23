import { useEffect, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { ArrowRight, Check, Pause, Play } from "lucide-react";
import { useProgress } from "../../lib/progress";
import { lessonUrl } from "../../lib/site";
import { SPRING, ink, withAlpha } from "../../lib/theme";
import { lessonInfo } from "../../patterns/catalog";
import { CYCLE } from "./content";

const N = CYCLE.length;
const STAGE_MS = 5000;
/** The ring, in the drawing's own units. */
const VIEW = { w: 640, h: 440 };
const RING = { cx: VIEW.w / 2, cy: VIEW.h / 2, rx: 250, ry: 168 };

/** A place on the ring; stage 0 is at the top, and they go round clockwise. */
function onRing(stage: number) {
  const angle = (stage / N) * 2 * Math.PI - Math.PI / 2;
  return { x: RING.cx + RING.rx * Math.cos(angle), y: RING.cy + RING.ry * Math.sin(angle) };
}

/** The part of the ring between two stages, as a line with enough points to look round. */
function arc(from: number, to: number) {
  const POINTS = 24;
  return Array.from({ length: POINTS + 1 }, (_, i) => {
    const { x, y } = onRing(from + ((to - from) * i) / POINTS);
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
}

/** The software cycle as a loop: a dot travels round it and explains each stage it reaches. */
export function CycleGraph() {
  const reduceMotion = useReducedMotion();
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(!reduceMotion);
  const { done } = useProgress();
  const stage = CYCLE[current];

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setCurrent((i) => (i + 1) % N), STAGE_MS);
    return () => window.clearInterval(t);
  }, [playing]);

  // The dot always takes the short way round.
  const place = useMotionValue(0);
  useEffect(() => {
    const now = place.get();
    const steps = ((((current - now) % N) + N + N / 2) % N) - N / 2;
    const controls = animate(place, now + steps, reduceMotion ? { duration: 0 } : { duration: 0.9, ease: "easeInOut" });
    return () => controls.stop();
  }, [current, place, reduceMotion]);
  const x = useTransform(place, (p) => onRing(p).x);
  const y = useTransform(place, (p) => onRing(p).y);

  const pick = (i: number) => {
    setPlaying(false);
    setCurrent(i);
  };

  return (
    <div className="grid items-center gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="relative mx-auto w-full max-w-[640px]" style={{ aspectRatio: `${VIEW.w} / ${VIEW.h}` }}>
        <svg viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} className="absolute inset-0 size-full overflow-visible" aria-hidden>
          <ellipse cx={RING.cx} cy={RING.cy} rx={RING.rx} ry={RING.ry} fill="none" strokeWidth={3} style={{ stroke: "var(--color-zinc-800)" }} />
          {CYCLE.map((s, i) => (
            <motion.path
              key={s.title}
              d={arc(i, i + 1)}
              fill="none"
              stroke={s.color}
              strokeWidth={3}
              strokeLinecap="round"
              initial={{ pathLength: 0, opacity: 0 }}
              whileInView={{ pathLength: 1, opacity: i === current ? 1 : 0.45 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.12 * i, opacity: { duration: 0.3 } }}
            />
          ))}
          <motion.circle cx={x} cy={y} r={46} fill={withAlpha(stage.color, 0.18)} />
        </svg>

        {CYCLE.map((s, i) => {
          const at = onRing(i);
          const active = i === current;
          const Icon = s.icon;
          return (
            <motion.button
              key={s.title}
              type="button"
              onClick={() => pick(i)}
              aria-pressed={active}
              aria-label={`Stage ${i + 1}: ${s.title}`}
              initial={{ opacity: 0, scale: 0.6 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ ...SPRING, delay: 0.1 * i }}
              className="absolute -ml-9 -mt-7 flex w-18 flex-col items-center gap-1"
              style={{ left: `${(at.x / VIEW.w) * 100}%`, top: `${(at.y / VIEW.h) * 100}%` }}
            >
              <span
                className="grid size-11 place-items-center rounded-2xl border-2 transition-colors duration-300 sm:size-14"
                style={{ borderColor: s.color, background: active ? s.color : "var(--color-zinc-900)", color: active ? "#0b0b0d" : ink(s.color) }}
              >
                <Icon size={22} aria-hidden />
              </span>
              <span className={`rounded-md bg-[var(--canvas)] px-1 text-[13px] font-semibold sm:text-[14px] ${active ? "text-zinc-50" : "text-zinc-400"}`}>{s.title}</span>
            </motion.button>
          );
        })}

        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Pause the cycle" : "Play the cycle"}
            className="pointer-events-auto grid size-11 place-items-center rounded-full border border-zinc-700 text-zinc-300 transition-colors hover:border-zinc-500 hover:text-zinc-50"
          >
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
        </div>
      </div>

      <div className="min-h-[340px] sm:min-h-[310px]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={stage.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            <h3 className="text-[22px] font-semibold tracking-tight text-zinc-50">
              <span className="mr-2 tabular-nums" style={{ color: ink(stage.color) }}>
                {current + 1}
              </span>
              {stage.title}
            </h3>
            <p className="mt-2 text-[16px] leading-relaxed text-zinc-300">{stage.what}</p>
            <p className="mt-2 text-[15px] leading-relaxed text-zinc-400">
              <span className="font-medium text-zinc-200">For example: </span>
              {stage.example}
            </p>
            <p className="mt-5 text-[14px] font-medium text-zinc-400">Lessons for this stage</p>
            <ul className="mt-1 divide-y divide-zinc-800">
              {stage.lessons.map((id) => (
                <li key={id}>
                  <a href={lessonUrl(id)} className="group flex items-center gap-2 py-2 text-[15px] text-zinc-100">
                    {lessonInfo(id).name}
                    {done.has(id) && <Check size={15} className="text-emerald-400 light:text-emerald-600" aria-label="Done" />}
                    <ArrowRight size={15} aria-hidden className="ml-auto text-zinc-500 transition-transform group-hover:translate-x-1 group-hover:text-zinc-100" />
                  </a>
                </li>
              ))}
            </ul>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
