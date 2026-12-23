import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, BookOpen, CircleCheck, CircleSlash, Cpu, Gauge, Lightbulb, MessageSquareQuote, Ruler, Scale, ScrollText } from "lucide-react";
import { CATEGORY_META, LEVEL_META, TRACK_META, ink, toneColor } from "../../lib/theme";
import { lessonInfo } from "../../patterns/catalog";
import { SPRING, withAlpha } from "../../lib/theme";
import { canDraw } from "../../lib/draw";
import { canMock } from "../../lib/mock";
import { drawUrl, mapUrl, mockUrl, zoomUrl } from "../../lib/site";
import { splitTerms } from "../../lib/glossary";
import { LEVELS, type FollowUp, type HeapKind, type InterviewCard, type LessonInfo, type Level, type Metric, type PatternGuide, type PatternId, type SimStep, type Track } from "../../patterns/types";
import { explained, rich } from "./rich";

const KIND_STYLE: Record<HeapKind, { label: string; color: string }> = {
  new: { label: "new", color: "#10b981" },
  ref: { label: "link", color: "#0ea5e9" },
  value: { label: "value", color: "#a1a1aa" },
  null: { label: "empty", color: "#f59e0b" },
  error: { label: "wrong", color: "#f43f5e" },
};

interface Props {
  lesson: PatternId;
  step: SimStep;
  index: number;
  total: number;
  accent: string;
  anti: boolean;
  /** Take all available height (compact bottom sheet). */
  fill?: boolean;
  /** Label before the insight line; defaults by mode. */
  insightLabel?: string;
  guide?: PatternGuide;
  interview?: InterviewCard;
  track: Track;
  onSelectPattern?: (id: PatternId) => void;
  next?: { lesson: LessonInfo; path: string };
}

function MetricTiles({ metrics, accent }: { metrics: Metric[]; accent: string }) {
  return (
    <div className="grid grid-cols-2 gap-2" aria-label="Live metrics">
      {metrics.map((m) => {
        const color = m.tone ? toneColor(m.tone, accent) : accent;
        return (
          <div key={m.label} className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2">
            <div className="flex items-center gap-1 text-[12px] text-zinc-400">
              <Gauge size={12} /> {m.label}
            </div>
            <div className="relative mt-0.5 h-5 overflow-hidden">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={m.value}
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.35 }}
                  className="font-mono text-[15px] font-semibold tabular-nums leading-5"
                  style={{ color: ink(color) }}
                >
                  {m.value}
                </motion.div>
              </AnimatePresence>
            </div>
            {m.bar !== undefined && (
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-zinc-800">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: color }}
                  initial={false}
                  animate={{ width: `${Math.max(2, Math.min(1, m.bar) * 100)}%` }}
                  transition={SPRING}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function LevelQuestions({ level, questions, accent }: { level: Level; questions: FollowUp[]; accent: string }) {
  const { label, hint, color } = LEVEL_META[level];
  return (
    <section aria-label={`${label} questions`}>
      <h5 className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-zinc-100">
        <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
        {label}
        <span className="font-normal text-zinc-400">{hint}</span>
      </h5>
      <div className="space-y-2">
        {questions.map((f) => (
          <Question key={f.q} question={f} accent={accent} />
        ))}
      </div>
    </section>
  );
}

function Question({ question: { q, a }, accent }: { question: FollowUp; accent: string }) {
  // The question itself is a button, so hard words that appear only there are explained under the answer.
  const inAnswer = new Set(splitTerms(a).map((p) => p.entry));
  const onlyInQuestion = splitTerms(q).filter((p) => p.entry && !inAnswer.has(p.entry));
  return (
    <details className="group rounded-xl border border-zinc-800 px-3 py-2 open:bg-zinc-900/60">
      <summary className="cursor-pointer list-none text-[14px] font-medium text-zinc-100 marker:hidden">
        <span className="mr-1.5 font-mono text-zinc-500 group-open:hidden">+</span>
        <span className="mr-1.5 hidden font-mono text-zinc-500 group-open:inline">−</span>
        {rich(q, accent)}
      </summary>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-zinc-300">{explained(a, accent)}</p>
      {onlyInQuestion.length > 0 && (
        <p className="mt-1.5 text-[13px] text-zinc-400">In the question: {explained(onlyInQuestion.map((p) => p.text).join(", "), accent)}</p>
      )}
    </details>
  );
}

const PracticeLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-[13.5px] font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-zinc-50">
    {children} <ArrowRight size={14} aria-hidden />
  </a>
);

function InterviewView({ lesson, card, accent }: { lesson: PatternId; card: InterviewCard; accent: string }) {
  return (
    <div className="space-y-4">
      <section className="rounded-xl border px-3 py-2.5" style={{ borderColor: withAlpha(accent, 0.3), background: withAlpha(accent, 0.07) }}>
        <h4 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: ink(accent) }}>
          <MessageSquareQuote size={13} /> Say this first (60 seconds)
        </h4>
        <p className="text-[14px] leading-relaxed text-zinc-300">{explained(card.pitch, accent)}</p>
      </section>
      <section>
        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">They will ask</h4>
        <div className="space-y-4">
          {LEVELS.map((level) => (
            <LevelQuestions key={level} level={level} questions={card.followUps.filter((f) => f.level === level)} accent={accent} />
          ))}
        </div>
      </section>
      <section>
        <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400 light:text-amber-700">
          <Scale size={13} /> Trade-offs to name
        </h4>
        <ul className="space-y-1.5">
          {card.tradeoffs.map((t, i) => (
            <li key={i} className="flex gap-2 text-[14px] leading-relaxed text-zinc-300">
              <span className="mt-[7px] size-1 shrink-0 rounded-full bg-amber-400" />
              <span>{explained(t, accent)}</span>
            </li>
          ))}
        </ul>
      </section>
      {card.numbers && card.numbers.length > 0 && (
        <section>
          <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <Ruler size={13} /> Numbers worth remembering
          </h4>
          <ul className="space-y-1">
            {card.numbers.map((n, i) => (
              <li key={i} className="font-mono text-[12.5px] text-zinc-300">
                {explained(n, accent)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(canDraw(lesson) || canMock(lesson)) && (
        <section>
          <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Try it from memory</h4>
          <div className="flex flex-wrap gap-2">
            {canDraw(lesson) && <PracticeLink href={drawUrl(lesson)}>Draw it, then defend it</PracticeLink>}
            {canMock(lesson) && <PracticeLink href={mockUrl(lesson)}>45-minute mock interview</PracticeLink>}
          </div>
        </section>
      )}
    </div>
  );
}

function GuideView({ lesson, guide, accent, onSelectPattern }: { lesson: PatternId; guide: PatternGuide; accent: string; onSelectPattern?: (id: PatternId) => void }) {
  const list = (items: string[], icon: ReactNode) => (
    <ul className="space-y-1.5">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2 text-[14px] leading-relaxed text-zinc-300">
          <span className="mt-[3px] shrink-0">{icon}</span>
          <span>{explained(item, accent)}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-4">
      <section>
        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-400 light:text-emerald-700">Use it when</h4>
        {list(guide.useWhen, <CircleCheck size={13} className="text-emerald-400 light:text-emerald-600" />)}
      </section>
      <section>
        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-rose-400 light:text-rose-700">Avoid it when</h4>
        {list(guide.avoidWhen, <CircleSlash size={13} className="text-rose-400 light:text-rose-600" />)}
      </section>
      <section>
        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Related patterns</h4>
        <div className="space-y-1.5">
          {guide.related.map((r) => {
            const target = lessonInfo(r.id);
            const { color } = CATEGORY_META[target.category];
            return (
              <button
                key={r.id}
                type="button"
                aria-label={`Open ${target.name}: ${r.note.replace(/[`*]/g, "")}`}
                onClick={() => onSelectPattern?.(r.id)}
                className="group flex w-full items-start gap-2.5 rounded-xl border border-zinc-800 px-3 py-2 text-left transition-colors hover:border-zinc-700 hover:bg-zinc-900"
              >
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ background: color }} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[14px] font-medium text-zinc-100">
                    {target.name}
                    <ArrowUpRight size={12} className="text-zinc-500 group-hover:text-zinc-200" />
                  </span>
                  <span className="block text-[13px] leading-snug text-zinc-400">{rich(r.note, accent)}</span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <PracticeLink href={mapUrl(lesson)}>See it on the map</PracticeLink>
          {lesson === "paymentSystem" && <PracticeLink href={zoomUrl()}>Fly inside this system</PracticeLink>}
        </div>
      </section>
    </div>
  );
}

export function NarrativeCard({ lesson, step, index, total, accent, anti, fill, insightLabel, guide, interview, track, onSelectPattern, next }: Props) {
  const [tab, setTab] = useState<"narrative" | "guide" | "interview">("narrative");
  const meta = TRACK_META[track];
  const showGuide = tab === "guide" && !!guide;
  const showInterview = tab === "interview" && !!interview;
  const tabs = [
    ["narrative", "What's happening", <ScrollText key="i" size={13} />],
    ["guide", "When to use", <BookOpen key="i" size={13} />],
    ...(interview ? ([["interview", "Interview", <MessageSquareQuote key="i" size={13} />]] as const) : []),
  ] as const;
  return (
    <section aria-label="Lesson notes" data-arrow-scroll className={`scroll-thin flex flex-col overflow-y-auto border-t border-zinc-800/80 ${fill ? "min-h-0 flex-1" : "max-h-[52%] min-h-[260px]"}`}>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-800/60 bg-zinc-950/85 px-4 py-2.5 backdrop-blur-md sideways:px-2.5 sideways:py-1">
        <div className="flex items-center gap-0.5 text-[12px] font-medium" role="tablist" aria-label="Notes tabs">
          {tabs.map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              disabled={id === "guide" && !guide}
              onClick={() => setTab(id)}
              className="relative z-0 flex items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 py-1 disabled:opacity-40"
              style={{ color: tab === id ? "var(--color-zinc-50)" : "var(--color-zinc-500)" }}
            >
              {tab === id && <motion.span layoutId="narrativeTab" transition={SPRING} className="absolute inset-0 -z-10 rounded-md bg-zinc-800" />}
              <span className="sideways:hidden" style={{ color: tab === id ? ink(accent) : undefined }}>{icon}</span>
              {label}
            </button>
          ))}
        </div>
        <span className="shrink-0 whitespace-nowrap font-mono text-[12px] tabular-nums text-zinc-400 max-xl:sr-only">
          step {index + 1}/{total}
        </span>
      </header>

      {showInterview && interview ? (
        <div className="px-4 py-3">
          <InterviewView lesson={lesson} card={interview} accent={accent} />
        </div>
      ) : showGuide && guide ? (
        <div className="px-4 py-3">
          <GuideView lesson={lesson} guide={guide} accent={accent} onSelectPattern={onSelectPattern} />
        </div>
      ) : (
      <div className="space-y-3 px-4 py-3">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${index}:${step.title}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
            className="space-y-3"
          >
            <h3 className="text-[16px] font-semibold leading-snug text-zinc-50">{rich(step.title, accent)}</h3>
            <p className="text-[14px] leading-relaxed text-zinc-300">{explained(step.narrative, accent)}</p>
            <div
              className="flex gap-2.5 rounded-xl border px-3 py-2.5"
              style={{ borderColor: withAlpha(accent, 0.3), background: withAlpha(accent, 0.07) }}
            >
              <Lightbulb size={15} color={ink(accent)} className="mt-0.5 shrink-0" />
              <p className="text-[13.5px] leading-relaxed text-zinc-300">
                <span className="font-semibold" style={{ color: ink(accent) }}>
                  {insightLabel ?? (anti ? meta.antiInsight : meta.insight)} ·{" "}
                </span>
                {explained(step.insight, accent)}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>

        {next && (
          <button
            type="button"
            onClick={() => onSelectPattern?.(next.lesson.id)}
            className="group flex w-full items-center gap-3 rounded-xl border border-emerald-500/60 bg-emerald-500/10 px-3 py-2.5 text-left transition-colors hover:border-emerald-400"
          >
            <CircleCheck size={18} className="shrink-0 text-emerald-400 light:text-emerald-600" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-zinc-100">Lesson done. Next: {next.lesson.name}</span>
              <span className="block text-[13px] text-zinc-400">From your path: {next.path}</span>
            </span>
            <ArrowRight size={16} className="shrink-0 text-zinc-400 transition-transform group-hover:translate-x-1" aria-hidden />
          </button>
        )}

        {step.metrics && step.metrics.length > 0 && <MetricTiles metrics={step.metrics} accent={accent} />}

        <div className="rounded-xl border border-zinc-800 bg-zinc-950/60">
          <div className="flex items-center gap-1.5 border-b border-zinc-800/80 px-3 py-1.5 text-[12px] font-medium text-zinc-400">
            <Cpu size={13} /> {meta.state}
          </div>
          <div className="divide-y divide-zinc-900 px-1 py-1">
            {step.heap.length === 0 && <div className="px-2 py-2 font-mono text-[11px] text-zinc-600">Nothing here yet</div>}
            <AnimatePresence initial={false}>
              {step.heap.map((h) => {
                const style = KIND_STYLE[h.kind];
                return (
                  <motion.div
                    key={h.name}
                    layout="position"
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    transition={SPRING}
                    className="flex items-center gap-2 px-2 py-1.5 font-mono text-[12px]"
                  >
                    <span
                      className="w-12 shrink-0 rounded px-1 text-center text-[10.5px] font-semibold"
                      style={{ color: ink(style.color), background: withAlpha(style.color, 0.12) }}
                    >
                      {style.label}
                    </span>
                    <span className="shrink-0 text-zinc-400">{h.name}</span>
                    <span className="text-zinc-600">=</span>
                    <span className="relative min-w-0 flex-1 overflow-hidden">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                          key={h.value}
                          initial={{ opacity: 0, y: -6, backgroundColor: withAlpha(style.color, 0.35) }}
                          animate={{ opacity: 1, y: 0, backgroundColor: withAlpha(style.color, 0) }}
                          exit={{ opacity: 0, y: 6 }}
                          transition={{ duration: 0.5 }}
                          className="block break-words rounded px-1 text-zinc-200"
                        >
                          {h.value}
                        </motion.span>
                      </AnimatePresence>
                    </span>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      </div>
      )}
    </section>
  );
}
