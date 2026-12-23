import { useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import type { Playback } from "../../hooks/usePlayback";
import { setPanel } from "../../lib/panel";
import { SPRING } from "../../lib/theme";
import type { CodeSource, InterviewCard, Lang, LessonInfo, PatternGuide, PatternId, SimStep, Track } from "../../patterns/types";
import { CodePanel } from "./CodePanel";
import { NarrativeCard, type NotesTab } from "./NarrativeCard";
import { SidePanel, type PanelShape } from "./SidePanel";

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
  /** Small screens show the code and the explanation one at a time, with tabs. */
  shape: PanelShape;
  big: boolean;
  onBigChange: (big: boolean) => void;
  playback: Playback;
  /** The quiz waits for a click in the diagram before it goes on. */
  waiting: boolean;
  insightLabel?: string;
  guide?: PatternGuide;
  interview?: InterviewCard;
  track: Track;
  onSelectPattern?: (id: PatternId) => void;
  /** What to do next, shown at the end of a lesson. */
  next?: { lesson: LessonInfo; path: string };
}

const PLAYER_BUTTON = "grid size-7 place-items-center rounded-md text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-50 disabled:opacity-40 max-lg:size-8";

export function Inspector(props: Props) {
  const { lesson, source, step, index, total, lang, onLangChange, accent, fileName, anti, onSeekTag, shape, big, onBigChange, playback, waiting, insightLabel, guide, interview, track, onSelectPattern, next } = props;
  const [tab, setTab] = useState<"notes" | "code">("notes");
  // Kept here, so it is still the same tab after the panel was minimized.
  const [notesTab, setNotesTab] = useState<NotesTab>("narrative");
  const code = (
    <CodePanel
      source={source}
      codeTag={step.codeTag}
      lang={lang}
      onLangChange={onLangChange}
      accent={accent}
      fileName={fileName}
      onSeekTag={onSeekTag}
      large={big && shape === "wide"}
    />
  );
  const notes = (
    <NarrativeCard
      tab={notesTab}
      onTabChange={setNotesTab}
      lesson={lesson}
      step={step}
      index={index}
      total={total}
      accent={accent}
      anti={anti}
      insightLabel={insightLabel}
      guide={guide}
      interview={interview}
      track={track}
      onSelectPattern={onSelectPattern}
      next={next}
    />
  );

  const tabs = (
    <div className="flex gap-1" role="tablist" aria-label="Inspector">
      {(["notes", "code"] as const).map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          aria-selected={tab === t}
          onClick={() => {
            setTab(t);
            setPanel({ minimized: false });
          }}
          className="relative z-0 rounded-md px-3 py-1 text-[13px] font-medium"
          style={{ color: tab === t ? "var(--color-zinc-50)" : "var(--color-zinc-500)" }}
        >
          {tab === t && <motion.span layoutId="inspectorTab" transition={SPRING} className="absolute inset-0 -z-10 rounded-md bg-zinc-800" />}
          {t === "code" ? "Code" : "Explanation"}
        </button>
      ))}
    </div>
  );

  const player = (
    <div className="flex items-center gap-0.5">
      <button type="button" className={PLAYER_BUTTON} aria-label="Previous step" title="Previous step (←)" onClick={playback.prev} disabled={index === 0}>
        <ChevronLeft size={16} />
      </button>
      <button type="button" className={PLAYER_BUTTON} aria-label={playback.playing ? "Pause the steps" : "Play the steps"} title="Play or pause (Space)" onClick={playback.toggle} disabled={waiting}>
        {playback.playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <button type="button" className={PLAYER_BUTTON} aria-label="Next step" title="Next step (→)" onClick={playback.next} disabled={waiting || playback.atEnd}>
        <ChevronRight size={16} />
      </button>
      {/* On large screens the explanation beside it says so. */}
      {shape !== "wide" && <span className="pl-1 font-mono text-[12px] tabular-nums text-zinc-400">{index + 1}/{total}</span>}
    </div>
  );

  return <SidePanel shape={shape} big={big} onBigChange={onBigChange} code={code} notes={notes} player={player} {...(shape === "wide" ? {} : { tabs, showing: tab })} />;
}
