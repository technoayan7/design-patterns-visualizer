import { Fragment, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, BookOpen, CircleCheck, CircleSlash, Cpu, Gauge, Lightbulb, MessageSquareQuote, Ruler, Scale, ScrollText } from "lucide-react";
import { CATEGORY_META, TRACK_META, toneColor } from "../../lib/theme";
import { PATTERN_BY_ID } from "../../patterns";
import { SPRING, withAlpha } from "../../lib/theme";
import type { HeapKind, InterviewCard, Metric, PatternGuide, PatternId, SimStep, Track } from "../../patterns/types";

const KIND_STYLE: Record<HeapKind, { label: string; color: string }> = {
  new: { label: "NEW", color: "#10b981" },
  ref: { label: "REF", color: "#0ea5e9" },
  value: { label: "VAL", color: "#a1a1aa" },
  null: { label: "NULL", color: "#f59e0b" },
  error: { label: "ERR", color: "#f43f5e" },
};

/** Renders `inline code`, **bold** and *emphasis* inside narrative strings. */
function rich(text: string, accent: string): ReactNode {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded px-1 py-px font-mono text-[11px]"
          style={{ background: withAlpha(accent, 0.12), color: "var(--color-zinc-200)" }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-zinc-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) {
      return (
        <em key={i} className="not-italic text-zinc-200 underline decoration-dotted underline-offset-2">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

interface Props {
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
}

function MetricTiles({ metrics, accent }: { metrics: Metric[]; accent: string }) {
  return (
    <div className="grid grid-cols-2 gap-2" aria-label="Live metrics">
      {metrics.map((m) => {
        const color = m.tone ? toneColor(m.tone, accent) : accent;
        return (
          <div key={m.label} className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2">
            <div className="flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-wider text-zinc-500">
              <Gauge size={10} /> {m.label}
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
                  style={{ color }}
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

function InterviewView({ card, accent }: { card: InterviewCard; accent: string }) {
  return (
    <div className="space-y-4">
      <section className="rounded-xl border px-3 py-2.5" style={{ borderColor: withAlpha(accent, 0.3), background: withAlpha(accent, 0.07) }}>
        <h4 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: accent }}>
          <MessageSquareQuote size={13} /> Say this first (60 seconds)
        </h4>
        <p className="text-[12.5px] leading-relaxed text-zinc-300">{rich(card.pitch, accent)}</p>
      </section>
      <section>
        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">They will ask</h4>
        <div className="space-y-2">
          {card.followUps.map((f, i) => (
            <details key={i} className="group rounded-xl border border-zinc-800 px-3 py-2 open:bg-zinc-900/60">
              <summary className="cursor-pointer list-none text-[12.5px] font-medium text-zinc-100 marker:hidden">
                <span className="mr-1.5 font-mono text-zinc-500 group-open:hidden">+</span>
                <span className="mr-1.5 hidden font-mono text-zinc-500 group-open:inline">−</span>
                {rich(f.q, accent)}
              </summary>
              <p className="mt-1.5 text-[12px] leading-relaxed text-zinc-400">{rich(f.a, accent)}</p>
            </details>
          ))}
        </div>
      </section>
      <section>
        <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400 light:text-amber-700">
          <Scale size={13} /> Trade-offs to name
        </h4>
        <ul className="space-y-1.5">
          {card.tradeoffs.map((t, i) => (
            <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-zinc-400">
              <span className="mt-[7px] size-1 shrink-0 rounded-full bg-amber-400" />
              <span>{rich(t, accent)}</span>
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
              <li key={i} className="font-mono text-[11.5px] text-zinc-300">
                {rich(n, accent)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function GuideView({ guide, accent, onSelectPattern }: { guide: PatternGuide; accent: string; onSelectPattern?: (id: PatternId) => void }) {
  const list = (items: string[], icon: ReactNode) => (
    <ul className="space-y-1.5">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-zinc-400">
          <span className="mt-[3px] shrink-0">{icon}</span>
          <span>{rich(item, accent)}</span>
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
            const target = PATTERN_BY_ID[r.id];
            const color = target ? CATEGORY_META[target.category].color : "var(--color-zinc-600)";
            return (
              <button
                key={r.id}
                type="button"
                disabled={!target}
                aria-label={`Open ${target?.name ?? r.id}: ${r.note.replace(/[`*]/g, "")}`}
                onClick={() => onSelectPattern?.(r.id)}
                className="group flex w-full items-start gap-2.5 rounded-xl border border-zinc-800 px-3 py-2 text-left transition-colors hover:border-zinc-700 hover:bg-zinc-900 disabled:opacity-50"
              >
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ background: color }} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[12.5px] font-medium text-zinc-100">
                    {target?.name ?? r.id}
                    {target && <ArrowUpRight size={12} className="text-zinc-500 group-hover:text-zinc-200" />}
                  </span>
                  <span className="block text-[11.5px] leading-snug text-zinc-500">{rich(r.note, accent)}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function NarrativeCard({ step, index, total, accent, anti, fill, insightLabel, guide, interview, track, onSelectPattern }: Props) {
  const [tab, setTab] = useState<"narrative" | "guide" | "interview">("narrative");
  const meta = TRACK_META[track];
  const showGuide = tab === "guide" && !!guide;
  const showInterview = tab === "interview" && !!interview;
  const tabs = [
    ["narrative", track === "lld" ? "Execution Narrative & Heap" : "What's happening", <ScrollText key="i" size={13} />],
    ["guide", "When to use", <BookOpen key="i" size={13} />],
    ...(interview ? ([["interview", "Interview", <MessageSquareQuote key="i" size={13} />]] as const) : []),
  ] as const;
  return (
    <section className={`scroll-thin flex flex-col overflow-y-auto border-t border-zinc-800/80 ${fill ? "min-h-0 flex-1" : "max-h-[52%] min-h-[260px]"}`}>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-800/60 bg-zinc-950/85 px-4 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-1 text-[12px] font-medium" role="tablist" aria-label="Narrative or guide">
          {tabs.map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              disabled={id === "guide" && !guide}
              onClick={() => setTab(id)}
              className="relative z-0 flex items-center gap-1.5 rounded-md px-2 py-1 disabled:opacity-40"
              style={{ color: tab === id ? "var(--color-zinc-50)" : "var(--color-zinc-500)" }}
            >
              {tab === id && <motion.span layoutId="narrativeTab" transition={SPRING} className="absolute inset-0 -z-10 rounded-md bg-zinc-800" />}
              <span style={{ color: tab === id ? accent : undefined }}>{icon}</span>
              {label}
            </button>
          ))}
        </div>
        <span className="font-mono text-[10.5px] tabular-nums text-zinc-500">
          step {index + 1}/{total}
        </span>
      </header>

      {showInterview && interview ? (
        <div className="px-4 py-3">
          <InterviewView card={interview} accent={accent} />
        </div>
      ) : showGuide && guide ? (
        <div className="px-4 py-3">
          <GuideView guide={guide} accent={accent} onSelectPattern={onSelectPattern} />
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
            <h3 className="text-[14px] font-semibold leading-snug text-zinc-50">{rich(step.title, accent)}</h3>
            <p className="text-[12.5px] leading-relaxed text-zinc-400">{rich(step.narrative, accent)}</p>
            <div
              className="flex gap-2.5 rounded-xl border px-3 py-2.5"
              style={{ borderColor: withAlpha(accent, 0.3), background: withAlpha(accent, 0.07) }}
            >
              <Lightbulb size={15} color={accent} className="mt-0.5 shrink-0" />
              <p className="text-[12px] leading-relaxed text-zinc-300">
                <span className="font-semibold" style={{ color: accent }}>
                  {insightLabel ?? (anti ? meta.antiInsight : meta.insight)} ·{" "}
                </span>
                {rich(step.insight, accent)}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>

        {step.metrics && step.metrics.length > 0 && <MetricTiles metrics={step.metrics} accent={accent} />}

        <div className="rounded-xl border border-zinc-800 bg-zinc-950/60">
          <div className="flex items-center gap-1.5 border-b border-zinc-800/80 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            <Cpu size={11} /> {meta.state}
          </div>
          <div className="divide-y divide-zinc-900 px-1 py-1">
            {step.heap.length === 0 && <div className="px-2 py-2 font-mono text-[11px] text-zinc-600">∅ nothing allocated yet</div>}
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
                    className="flex items-center gap-2 px-2 py-1.5 font-mono text-[11px]"
                  >
                    <span
                      className="w-10 shrink-0 rounded px-1 text-center text-[9px] font-semibold"
                      style={{ color: style.color, background: withAlpha(style.color, 0.12) }}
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
                          className="block truncate rounded px-1 text-zinc-200"
                          title={h.value}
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
