import { useState } from "react";
import { motion } from "framer-motion";
import { SPRING } from "../../lib/theme";
import type { CodeSource, InterviewCard, Lang, LessonInfo, PatternGuide, PatternId, SimStep, Track } from "../../patterns/types";
import { CodePanel } from "./CodePanel";
import { NarrativeCard } from "./NarrativeCard";

interface Props {
  lesson: PatternId;
  /** `null` while loading. */
  source: CodeSource | "failed" | null;
  step: SimStep;
  index: number;
  total: number;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  accent: string;
  fileName: string;
  anti: boolean;
  onSeekTag?: (tag: string) => void;
  /** Small screens: a bottom sheet with Code / Narrative tabs instead of a side column. */
  compact?: boolean;
  insightLabel?: string;
  guide?: PatternGuide;
  interview?: InterviewCard;
  track: Track;
  onSelectPattern?: (id: PatternId) => void;
  /** What to do next, shown at the end of a lesson. */
  next?: { lesson: LessonInfo; path: string };
}

type Tab = "narrative" | "code";

export function Inspector(props: Props) {
  const { lesson, source, step, index, total, lang, onLangChange, accent, fileName, anti, onSeekTag, compact, insightLabel, guide, interview, track, onSelectPattern, next } = props;
  const [tab, setTab] = useState<Tab>("narrative");
  const code = (
    <CodePanel
      source={source}
      codeTag={step.codeTag}
      lang={lang}
      onLangChange={onLangChange}
      accent={accent}
      fileName={fileName}
      onSeekTag={onSeekTag}
    />
  );
  const narrative = (
    <NarrativeCard
      lesson={lesson}
      step={step}
      index={index}
      total={total}
      accent={accent}
      anti={anti}
      fill={compact}
      insightLabel={insightLabel}
      guide={guide}
      interview={interview}
      track={track}
      onSelectPattern={onSelectPattern}
      next={next}
    />
  );

  if (compact) {
    return (
      <aside className="flex h-[44%] min-h-[240px] shrink-0 flex-col border-t border-zinc-800/80 max-sm:h-[37%] sideways:h-full sideways:min-h-0 sideways:w-[40%] sideways:min-w-[286px] sideways:border-l sideways:border-t-0 bg-zinc-950/80 backdrop-blur-md">
        <div className="flex gap-1 border-b border-zinc-800/80 px-3 py-1.5 max-sm:py-1 sideways:py-1" role="tablist" aria-label="Inspector">
          {(["narrative", "code"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className="relative z-0 rounded-md px-3 py-1 text-[13px] font-medium"
              style={{ color: tab === t ? "var(--color-zinc-50)" : "var(--color-zinc-500)" }}
            >
              {tab === t && <motion.span layoutId="inspectorTab" transition={SPRING} className="absolute inset-0 -z-10 rounded-md bg-zinc-800" />}
              {t === "code" ? "Code" : "Explanation"}
            </button>
          ))}
        </div>
        {tab === "code" ? code : narrative}
      </aside>
    );
  }

  return (
    <aside className="flex h-full w-[440px] shrink-0 flex-col border-l border-zinc-800/80 bg-zinc-950/70 backdrop-blur-md max-xl:w-[380px]">
      {code}
      {narrative}
    </aside>
  );
}
