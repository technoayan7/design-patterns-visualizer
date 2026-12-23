import { motion } from "framer-motion";
import { Focus, Maximize, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import type { ReactNode } from "react";
import { SPRING, withAlpha } from "../../lib/theme";
import { SPEEDS, type Playback } from "../../hooks/usePlayback";

interface Props {
  playback: Playback;
  total: number;
  accent: string;
  /** Narrow stage (phones, side by side): drop labels that would not fit. */
  compact?: boolean;
  follow: boolean;
  /** Set only when the diagram is too big to read whole, so there is a choice to make. */
  onFollowChange?: (follow: boolean) => void;
}

function DockButton({ onClick, label, children, disabled }: { onClick: () => void; label: string; children: ReactNode; disabled?: boolean }) {
  return (
    <motion.button
      type="button"
      whileHover={{ scale: disabled ? 1 : 1.08 }}
      whileTap={{ scale: disabled ? 1 : 0.92 }}
      transition={SPRING}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="grid size-9 shrink-0 place-items-center rounded-lg text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-50 disabled:opacity-30"
    >
      {children}
    </motion.button>
  );
}

export function PlaybackDock({ playback, total, accent, compact, follow, onFollowChange }: Props) {
  const { index, playing, speed, stepMs } = playback;
  const nextSpeed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
  const viewLabel = follow ? "Whole diagram" : "Follow the steps";

  return (
    <motion.div
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={SPRING}
      className="glass pointer-events-auto flex max-w-full flex-col gap-2 rounded-2xl px-3 pb-2.5 pt-2 max-sm:gap-0.5 max-sm:pb-1 max-sm:pt-1"
    >
      {/* scrubber */}
      <div className="flex items-center gap-[3px] px-1">
        {Array.from({ length: total }, (_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => playback.seek(i)}
            aria-label={`Go to step ${i + 1}`}
            className="group relative h-3 flex-1 min-w-[6px]"
          >
            <span
              className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full transition-colors group-hover:h-[5px]"
              style={{ background: i <= index ? accent : "var(--color-zinc-700)", opacity: i <= index ? 1 : 0.8 }}
            />
            {/* Fills while the step is being read, so a long step doesn't look stuck. */}
            {playing && i === index + 1 && (
              <motion.span
                key={`${index}:${stepMs}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: stepMs / 1000, ease: "linear" }}
                className="absolute inset-x-0 top-1/2 -mt-[1.5px] h-[3px] origin-left rounded-full"
                style={{ background: accent, opacity: 0.6 }}
                aria-hidden
              />
            )}
            {i === index && (
              <motion.span
                layoutId="dockScrubHead"
                transition={SPRING}
                className="absolute left-1/2 top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white ring-1 ring-black/10"
                style={{ boxShadow: `0 0 10px ${accent}` }}
              />
            )}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-center gap-1.5">
        <DockButton onClick={playback.reset} label="Reset (R)">
          <RotateCcw size={15} />
        </DockButton>
        <DockButton onClick={playback.prev} label="Step back (←)" disabled={index === 0}>
          <SkipBack size={16} />
        </DockButton>
        <motion.button
          type="button"
          onClick={playback.toggle}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.92 }}
          transition={SPRING}
          aria-label={playing ? "Pause (Space)" : "Play (Space)"}
          title={playing ? "Pause (Space)" : "Play (Space)"}
          className="grid size-10 shrink-0 place-items-center rounded-xl text-zinc-950"
          style={{ background: accent, boxShadow: `0 0 24px -4px ${withAlpha(accent, 0.8)}` }}
        >
          {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="translate-x-px" />}
        </motion.button>
        <DockButton onClick={playback.next} label="Step forward (→)" disabled={playback.atEnd}>
          <SkipForward size={16} />
        </DockButton>

        {!compact && <div className="mx-1 h-6 w-px bg-zinc-800" />}

        {/* Narrow stages get one button that cycles through the speeds. */}
        {compact ? <button
          type="button"
          onClick={() => playback.setSpeed(nextSpeed)}
          aria-label={`Speed ${speed}x, change to ${nextSpeed}x`}
          className="h-9 shrink-0 rounded-lg px-2 font-mono text-[13px] text-zinc-300 hover:bg-zinc-800"
        >
          {speed}x
        </button> : <div className="relative flex rounded-lg bg-zinc-950/60 p-0.5">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => playback.setSpeed(s)}
              className="relative z-0 rounded-md px-2 py-1 font-mono text-[12px] text-zinc-400 transition-colors data-[on=true]:text-zinc-50"
              data-on={s === speed}
            >
              {s === speed && (
                <motion.span layoutId="speedPill" transition={SPRING} className="absolute inset-0 -z-10 rounded-md bg-zinc-800" />
              )}
              {s}x
            </button>
          ))}
        </div>}

        {onFollowChange && (
          <button
            type="button"
            onClick={() => onFollowChange(!follow)}
            aria-label={viewLabel}
            title={viewLabel}
            className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[12.5px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-50"
          >
            {follow ? <Maximize size={15} /> : <Focus size={15} />}
            {!compact && <span className="hidden @min-[660px]:inline">{viewLabel}</span>}
          </button>
        )}

        <span className="ml-1 shrink-0 font-mono text-[13px] tabular-nums text-zinc-200">
          {index + 1}
          <span className="text-zinc-500"> / {total}</span>
        </span>
      </div>
    </motion.div>
  );
}
