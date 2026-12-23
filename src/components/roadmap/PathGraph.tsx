import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { Check, Flag } from "lucide-react";
import { NIGHT_PLATE } from "../../lib/night";
import type { Chapter, LearningPath } from "../../lib/paths";
import { setDone } from "../../lib/progress";
import { lessonUrl } from "../../lib/site";
import { CATEGORY_META, SOFT_SPRING, ink, withAlpha } from "../../lib/theme";
import { lessonInfo } from "../../patterns/catalog";
import type { PatternId } from "../../patterns/types";
import { Comet } from "../night/Comet";
import { Night } from "../night/Night";
import { MiniPreview } from "../layout/MiniPreview";
import { chapterColor } from "./content";
import { buildTrail, type MeasuredChapter } from "./trail";

const FINISH_COLOR = "#22c55e";
/** One light travels the path for every this many pixels, at this speed. */
const LIGHT_EVERY = 900;
const LIGHT_SPEED = 170;

/** Measures the circles and cards after layout, and again when anything changes size. */
function useMeasuredChapters() {
  const ref = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<{ width: number; height: number; chapters: MeasuredChapter[] }>({ width: 0, height: 0, chapters: [] });
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const measure = () => {
      const base = root.getBoundingClientRect();
      const chapters = [...root.querySelectorAll("[data-chapter]")].map((chapter) => {
        const hub = chapter.querySelector("[data-hub]")!.getBoundingClientRect();
        return {
          hub: { x: hub.x + hub.width / 2 - base.x, y: hub.y + hub.height / 2 - base.y },
          topics: [...chapter.querySelectorAll("[data-topic]")].map((topic) => {
            const r = topic.getBoundingClientRect();
            return { left: r.left - base.x, right: r.right - base.x, top: r.top - base.y, bottom: r.bottom - base.y };
          }),
        };
      });
      setMeasured({ width: base.width, height: base.height, chapters });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);
  return { ref, ...measured };
}

/** The chapter's number inside a ring that fills up as its lessons get done. */
function Hub({ label, color, share, size }: { label: ReactNode; color: string; share: number; size: number }) {
  const r = 21;
  return (
    <span className="relative grid shrink-0 place-items-center rounded-full bg-zinc-900" style={{ width: size, height: size }}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={24} cy={24} r={r} fill="none" strokeWidth={4} stroke={withAlpha(color, 0.3)} />
        <motion.circle cx={24} cy={24} r={r} fill="none" strokeWidth={4} strokeLinecap="round" stroke={color} initial={false} animate={{ pathLength: share, opacity: share > 0 ? 1 : 0 }} transition={SOFT_SPRING} />
      </svg>
      <span className="relative font-semibold tabular-nums" style={{ color: ink(color), fontSize: size * 0.36 }}>
        {label}
      </span>
    </span>
  );
}

function TopicCard({ id, number, color, isDone, isNext }: { id: PatternId; number: number; color: string; isDone: boolean; isNext: boolean }) {
  const lesson = lessonInfo(id);
  const [active, setActive] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ ...SOFT_SPRING, delay: 0.15 }}
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => setActive(false)}
      className="relative flex h-full items-center gap-3 rounded-2xl border py-3 pl-3 pr-3.5 transition-[border-color,box-shadow] duration-200"
      style={{
        borderColor: active || isNext ? color : withAlpha(color, 0.35),
        background: `linear-gradient(180deg, ${withAlpha(color, active || isNext ? 0.22 : 0.1)}, ${withAlpha(color, 0.02)}), ${NIGHT_PLATE}`,
        boxShadow: active || isNext ? `0 0 0 4px ${withAlpha(color, 0.12)}, 0 0 34px ${withAlpha(color, 0.35)}` : undefined,
      }}
    >
      <button
        type="button"
        aria-pressed={isDone}
        aria-label={`Mark ${lesson.name} as done`}
        title={isDone ? "Done. Click to undo" : "Mark as done"}
        onClick={() => setDone(id, !isDone)}
        className="group relative z-10 -m-1.5 grid size-11 shrink-0 place-items-center"
      >
        <span
          className="grid size-8 place-items-center rounded-full border-2 text-[13px] font-semibold tabular-nums transition-colors"
          style={isDone ? { background: FINISH_COLOR, borderColor: FINISH_COLOR, color: "#06210f" } : { borderColor: withAlpha(color, 0.7), color: ink(color) }}
        >
          {isDone ? (
            <Check size={16} strokeWidth={3} aria-hidden />
          ) : (
            <>
              <span className="group-hover:hidden">{number}</span>
              <Check size={15} aria-hidden className="hidden group-hover:block" />
            </>
          )}
        </span>
      </button>
      <span className="min-w-0 flex-1">
        {/* The link covers the whole card, except for the tick button. */}
        <a href={lessonUrl(id)} className="block text-[15px] font-medium leading-snug text-zinc-100 after:absolute after:inset-0 after:rounded-2xl">
          {lesson.name}
        </a>
        <span className="mt-0.5 block text-[13px] leading-snug text-zinc-400">{lesson.tagline}</span>
        {isNext && (
          <span className="mt-1 block text-[13px] font-semibold" style={{ color: ink(color) }}>
            Your next lesson
          </span>
        )}
      </span>
      <span className="max-lg:hidden">
        <MiniPreview preview={lesson.preview} color={CATEGORY_META[lesson.category].color} active={active} />
      </span>
    </motion.div>
  );
}

const doneIn = (chapter: Chapter, done: ReadonlySet<PatternId>) => chapter.lessons.filter((id) => done.has(id)).length;

interface Props {
  path: LearningPath;
  done: ReadonlySet<PatternId>;
  next: PatternId | null;
  /** Shown at the end of the path. */
  finish: ReactNode;
}

/**
 * A learning path as one long graph: a line runs through the chapters, and branches off to every lesson.
 * It draws itself as you scroll, and small lights show which way to go.
 */
export function PathGraph({ path, done, next, finish }: Props) {
  const { ref, width, height, chapters } = useMeasuredChapters();
  const trail = useMemo(() => buildTrail(chapters), [chapters]);
  const reduceMotion = useReducedMotion();
  const gradient = useId();
  const [reached, setReached] = useState(0);

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 65%", "end 65%"] });
  const drawn = useSpring(scrollYProgress, { stiffness: 90, damping: 24 });
  useMotionValueEvent(scrollYProgress, "change", (p) => setReached(Math.max(0, chapters.findLastIndex((c) => c.hub.y <= p * height + 40))));

  const colors = [...path.chapters.map((_, i) => chapterColor(i)), FINISH_COLOR];
  const lights = Math.max(1, Math.round(height / LIGHT_EVERY));
  const lightTime = height / LIGHT_SPEED;
  const numbers = new Map(path.chapters.flatMap((c) => c.lessons).map((id, i) => [id, i + 1]));

  return (
    // Clipped, not hidden: a hidden overflow would stop the bar from sticking.
    <Night stars className="overflow-clip rounded-3xl px-4 pb-12 sm:px-8">
      <nav aria-label="Chapters" className="scroll-thin sticky top-0 z-20 -mx-4 overflow-x-auto border-b border-zinc-800 bg-[var(--canvas)] px-4 py-2.5 sm:-mx-8 sm:px-8">
        <ol className="mx-auto flex w-max items-center">
          {path.chapters.map((c, i) => (
            <li key={c.title} className="flex items-center">
              {i > 0 && <span aria-hidden className="h-0.5 w-3 transition-colors duration-500 sm:w-6" style={{ background: i <= reached ? colors[i] : "var(--color-zinc-700)" }} />}
              <a
                href={`#chapter-${i + 1}`}
                title={c.title}
                aria-label={`Chapter ${i + 1}: ${c.title}, ${doneIn(c, done)} of ${c.lessons.length} done`}
                aria-current={i === reached ? "step" : undefined}
                className="flex items-center gap-2 rounded-full transition-shadow"
                style={{ boxShadow: i === reached ? `0 0 0 3px ${withAlpha(colors[i], 0.3)}` : undefined }}
              >
                <Hub label={i + 1} color={colors[i]} share={doneIn(c, done) / c.lessons.length} size={34} />
                {i === reached && <span className="whitespace-nowrap pr-3 text-[13px] font-medium text-zinc-100 max-sm:hidden">{c.title}</span>}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div ref={ref} className="relative pt-10">
        <svg width={width} height={height} className="pointer-events-none absolute left-0 top-0" aria-hidden>
          <defs>
            <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={Math.max(1, height)}>
              {/* A chapter keeps its colour until just before the next one starts. */}
              {chapters.flatMap((c, i) => [
                <stop key={`${i} start`} offset={c.hub.y / height} stopColor={colors[i]} />,
                <stop key={`${i} end`} offset={Math.max(c.hub.y, (chapters[i + 1]?.hub.y ?? 0) - 70) / height} stopColor={colors[i]} />,
              ])}
            </linearGradient>
          </defs>
          <path d={trail.trunk} fill="none" strokeWidth={3} style={{ stroke: "var(--color-zinc-700)" }} />
          {trail.branches.map(({ d, end, chapter }, i) => (
            <g key={i}>
              <motion.path
                d={d}
                fill="none"
                stroke={colors[chapter]}
                strokeWidth={2.5}
                initial={{ pathLength: 0, opacity: 0 }}
                whileInView={{ pathLength: 1, opacity: 0.75 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, ease: "easeOut" }}
              />
              <circle cx={end.x} cy={end.y} r={4} fill={colors[chapter]} stroke={colors[chapter]} strokeWidth={11} strokeOpacity={0.25} />
            </g>
          ))}
          {[[18, 0.1], [9, 0.22], [3.5, 1]].map(([thick, opacity]) => (
            <motion.path key={thick} d={trail.trunk} fill="none" stroke={`url(#${gradient})`} strokeWidth={thick} strokeOpacity={opacity} style={{ pathLength: reduceMotion ? 1 : drawn }} />
          ))}
          {!reduceMotion &&
            trail.trunk &&
            Array.from({ length: lights }, (_, i) => <Comet key={i} d={trail.trunk} color="#ffb648" seconds={lightTime} delay={(-lightTime * i) / lights} tail={130 / height} />)}
        </svg>

        {path.chapters.map((c, i) => (
          <section key={c.title} id={`chapter-${i + 1}`} data-chapter aria-label={`Chapter ${i + 1}: ${c.title}`} className="relative scroll-mt-16 pb-14">
            <header className="flex gap-4 md:flex-col md:items-center md:gap-0 md:text-center">
              <span data-hub className="size-12 shrink-0 md:size-16">
                <span className="hidden md:block">
                  <Hub label={i + 1} color={colors[i]} share={doneIn(c, done) / c.lessons.length} size={64} />
                </span>
                <span className="md:hidden">
                  <Hub label={i + 1} color={colors[i]} share={doneIn(c, done) / c.lessons.length} size={48} />
                </span>
              </span>
              {/* Its background hides the line behind the words. */}
              <div className="max-w-[52ch] md:bg-[var(--canvas)] md:px-4 md:pb-1 md:pt-3">
                <h3 className="text-[21px] font-semibold tracking-tight text-zinc-50">{c.title}</h3>
                <p className="mt-0.5 text-[13.5px] font-medium" style={{ color: ink(colors[i]) }}>
                  {c.when && `${c.when} · `}
                  {doneIn(c, done)} of {c.lessons.length} done
                </p>
                <p className="mt-1 text-[15px] leading-relaxed text-zinc-400">{c.why}</p>
              </div>
            </header>
            <ol className="mt-7 grid gap-y-5 max-md:pl-14 md:grid-cols-2 md:gap-x-36">
              {c.lessons.map((id) => (
                <li key={id} data-topic>
                  <TopicCard id={id} number={numbers.get(id) ?? 0} color={colors[i]} isDone={done.has(id)} isNext={id === next} />
                </li>
              ))}
            </ol>
          </section>
        ))}

        <div data-chapter className="relative flex gap-4 md:flex-col md:items-center md:text-center">
          <span data-hub className="grid size-12 shrink-0 place-items-center rounded-full border-4 bg-zinc-900 md:size-16" style={{ borderColor: FINISH_COLOR }}>
            <Flag size={22} color={ink(FINISH_COLOR)} aria-hidden />
          </span>
          <div className="min-w-0 max-w-[52ch]">{finish}</div>
        </div>
      </div>
    </Night>
  );
}
