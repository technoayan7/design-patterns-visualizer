import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Circle, Columns2, GraduationCap, Hammer, Link2, Menu, Moon, Square, Sun, Volume2, VolumeX, Workflow } from "lucide-react";
import type { ReactNode } from "react";
import type { RecorderState } from "../../hooks/useRecorder";
import { ANTI_COLOR, CATEGORY_META, TRACK_META, SPRING, withAlpha } from "../../lib/theme";
import type { PatternDefinition } from "../../patterns/types";
import type { ThemeMode } from "../../lib/themeMode";

interface Props {
  pattern: PatternDefinition;
  anti: boolean;
  onAntiChange: (anti: boolean) => void;
  audio: boolean;
  onAudioChange: (audio: boolean) => void;
  onShare: () => Promise<boolean>;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  split: boolean;
  onSplitChange: (split: boolean) => void;
  quiz: boolean;
  onQuizChange: (quiz: boolean) => void;
  recorder: RecorderState;
  onRecord: () => void;
  compact: boolean;
  onMenu: () => void;
  refactor: boolean;
  onRefactorChange: (refactor: boolean) => void;
  canRefactor: boolean;
}

function IconToggle({
  on,
  onClick,
  label,
  color,
  children,
  pressed = true,
}: {
  on: boolean;
  onClick: () => void;
  label: string;
  color: string;
  children: ReactNode;
  pressed?: boolean;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.9 }}
      transition={SPRING}
      onClick={onClick}
      aria-pressed={pressed ? on : undefined}
      aria-label={label}
      title={label}
      className="grid size-9 shrink-0 place-items-center rounded-xl border border-zinc-800 transition-colors hover:border-zinc-700"
      style={{ color: on ? color : "var(--color-zinc-500)", background: on ? withAlpha(color, 0.1) : "transparent" }}
    >
      {children}
    </motion.button>
  );
}

export function TopBar(props: Props) {
  const { pattern, anti, onAntiChange, audio, onAudioChange, onShare, theme, onThemeChange } = props;
  const { split, onSplitChange, quiz, onQuizChange, recorder, onRecord, compact, onMenu, refactor, onRefactorChange, canRefactor } = props;
  const meta = CATEGORY_META[pattern.category];
  const trackMeta = TRACK_META[meta.track];
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const ok = await onShare();
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center gap-2 border-b border-zinc-800/80 bg-zinc-950/80 px-3 backdrop-blur-md sm:gap-4 sm:px-4">
      {compact && (
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open library"
          className="grid size-9 shrink-0 place-items-center rounded-xl border border-zinc-800 text-zinc-300"
        >
          <Menu size={16} />
        </button>
      )}
      <div className="hidden items-center gap-2.5 sm:flex">
        <a
          href="/"
          aria-label="Home: all lessons"
          title="All lessons"
          className="grid size-8 place-items-center rounded-lg border border-zinc-800 bg-gradient-to-br from-zinc-800 to-zinc-950 transition-colors hover:border-zinc-600"
        >
          <Workflow size={16} className="text-zinc-200" />
        </a>
        <span className="hidden text-[12px] font-medium text-zinc-500 lg:inline">{trackMeta.label}</span>
        <span className="hidden text-zinc-700 lg:inline">/</span>
      </div>

      <div className="flex min-w-0 items-center gap-3">
        <AnimatePresence mode="wait" initial={false}>
          <motion.h1
            key={pattern.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={SPRING}
            className="truncate text-[15px] font-semibold tracking-tight text-zinc-50"
          >
            {pattern.name}
          </motion.h1>
        </AnimatePresence>
        <motion.span
          layout
          transition={SPRING}
          className="hidden rounded-full sm:inline px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: meta.color, background: withAlpha(meta.color, 0.12), boxShadow: `inset 0 0 0 1px ${withAlpha(meta.color, 0.4)}` }}
        >
          {meta.label}
        </motion.span>
        <span className="hidden max-w-[440px] truncate text-[12px] text-zinc-500 2xl:inline">{pattern.intent}</span>
      </div>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={anti}
          onClick={() => onAntiChange(!anti)}
          className="flex items-center gap-2.5 rounded-xl border px-3 py-1.5 transition-colors"
          style={{
            borderColor: anti ? withAlpha(ANTI_COLOR, 0.55) : "var(--color-zinc-800)",
            background: anti ? withAlpha(ANTI_COLOR, 0.1) : "transparent",
          }}
          title={`${trackMeta.compare} (A)`}
          aria-label={trackMeta.compare.charAt(0) + trackMeta.compare.slice(1).toLowerCase()}
        >
          <span className="hidden flex-col items-start leading-tight md:flex">
            <span className="text-[11.5px] font-medium text-zinc-200">{trackMeta.compare}</span>
            <span className="text-[9.5px] text-zinc-500">{trackMeta.compareHint}</span>
          </span>
          <span className="relative h-5 w-9 rounded-full transition-colors" style={{ background: anti ? ANTI_COLOR : "var(--color-zinc-700)" }}>
            <motion.span
              className="absolute top-0.5 size-4 rounded-full bg-white shadow"
              animate={{ left: anti ? 18 : 2 }}
              transition={SPRING}
            />
          </span>
        </button>

        {canRefactor && (
          <IconToggle on={refactor} onClick={() => onRefactorChange(!refactor)} label={meta.track === "lld" ? "Refactor walkthrough: anti-pattern → pattern (F)" : "Scale it up: naive setup → final design (F)"} color={meta.color}>
            <Hammer size={16} />
          </IconToggle>
        )}
        {!compact && (
          <IconToggle on={split} onClick={() => onSplitChange(!split)} label="Split compare: pattern vs anti-pattern (S)" color={meta.color}>
            <Columns2 size={16} />
          </IconToggle>
        )}
        <IconToggle on={quiz} onClick={() => onQuizChange(!quiz)} label="Quiz: predict the next call (Q)" color={meta.color}>
          <GraduationCap size={16} />
        </IconToggle>
        {recorder !== "unsupported" && !compact && (
          <IconToggle
            on={recorder === "recording"}
            onClick={onRecord}
            label={recorder === "recording" ? "Stop recording and download" : "Record this run as a video"}
            color="#f43f5e"
            pressed={false}
          >
            {recorder === "recording" ? <Square size={13} fill="currentColor" /> : <Circle size={15} />}
          </IconToggle>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          transition={SPRING}
          onClick={() => onAudioChange(!audio)}
          aria-pressed={audio}
          title={audio ? "Mute step pulses" : "Enable step pulses"}
          aria-label={audio ? "Mute step pulses" : "Enable step pulses"}
          className="grid size-9 place-items-center rounded-xl border border-zinc-800 transition-colors hover:border-zinc-700"
          style={{ color: audio ? meta.color : "var(--color-zinc-500)", background: audio ? withAlpha(meta.color, 0.1) : "transparent" }}
        >
          {audio ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          transition={SPRING}
          onClick={() => onThemeChange(theme === "dark" ? "light" : "dark")}
          aria-label={theme === "dark" ? "Switch to light mode (T)" : "Switch to dark mode (T)"}
          title={theme === "dark" ? "Light mode (T)" : "Dark mode (T)"}
          className="grid size-9 place-items-center overflow-hidden rounded-xl border border-zinc-800 text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ y: 14, rotate: -60, opacity: 0 }}
              animate={{ y: 0, rotate: 0, opacity: 1 }}
              exit={{ y: -14, rotate: 60, opacity: 0 }}
              transition={SPRING}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </motion.span>
          </AnimatePresence>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          transition={SPRING}
          onClick={share}
          aria-label="Copy a link to this exact state"
          className="flex h-9 shrink-0 items-center gap-2 rounded-xl bg-zinc-100 px-3 text-[12px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-50"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={copied ? "ok" : "link"}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={SPRING}
            >
              {copied ? <Check size={14} /> : <Link2 size={14} />}
            </motion.span>
          </AnimatePresence>
          <span className="hidden lg:inline">{copied ? "Copied!" : "Share State URL"}</span>
        </motion.button>
      </div>
    </header>
  );
}
