import { useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Check, ChevronsLeft, ChevronsRight, Keyboard } from "lucide-react";
import { useProgress } from "../../lib/progress";
import { roadmapUrl } from "../../lib/site";
import { CATEGORY_META, SPRING, TRACK_META, ink, withAlpha } from "../../lib/theme";
import { CATEGORIES, LESSONS, lessonInfo } from "../../patterns/catalog";
import { TRACKS, type PatternId, type Track } from "../../patterns/types";
import { MiniPreview } from "./MiniPreview";
import { SearchButton } from "./SearchButton";

interface Props {
  open: boolean;
  onToggle: () => void;
  current: PatternId;
  onSelect: (id: PatternId) => void;
  /** Small screens: slide over the stage and close after picking. */
  overlay?: boolean;
}

const SHORTCUTS: Array<[string, string]> = [
  ["/", "search"],
  ["↑ ↓", "switch lesson"],
  ["Space", "play / pause"],
  ["← →", "step"],
  ["R", "start again"],
  ["A", "without the pattern"],
  ["T", "light / dark"],
  ["S", "side by side"],
  ["Q", "quiz"],
  ["F", "build it step by step"],
  ["C", "hide / show the code panel"],
  ["E", "code and explanation, big"],
];

export function PatternDrawer({ open, onToggle, current, onSelect, overlay }: Props) {
  if (overlay) {
    return (
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-30 bg-black/50"
              onClick={onToggle}
            />
            <motion.div
              key="sheet"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={SPRING}
              className="fixed inset-y-0 left-0 z-40 shadow-2xl"
            >
              <DrawerBody open onToggle={onToggle} current={current} onSelect={(id) => { onSelect(id); onToggle(); }} />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    );
  }
  return <DrawerBody open={open} onToggle={onToggle} current={current} onSelect={onSelect} />;
}

const countIn = (track: Track) => LESSONS.filter((p) => CATEGORY_META[p.category].track === track).length;

function DrawerBody({ open, onToggle, current, onSelect }: Props) {
  const currentTrack = CATEGORY_META[lessonInfo(current).category].track;
  // Which track the list shows. Follows the current lesson when it changes track (↑/↓, links).
  const [picked, setPicked] = useState<{ track: Track; for: PatternId }>({ track: currentTrack, for: current });
  const track = picked.for === current ? picked.track : currentTrack;
  const { done } = useProgress();
  const pick = (t: Track) => setPicked({ track: t, for: current });
  return (
    <motion.aside
      animate={{ width: open ? 288 : 64 }}
      initial={false}
      transition={SPRING}
      aria-label="Lesson library"
      className="relative flex h-full shrink-0 flex-col overflow-hidden border-r border-zinc-800/80 bg-zinc-950/95 backdrop-blur-md"
    >
      <div className={`flex items-center pb-2 pt-3 ${open ? "justify-between px-3" : "justify-center"}`}>
        <AnimatePresence initial={false}>
          {open && (
            <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex gap-4 whitespace-nowrap pl-1 text-[13px] text-zinc-400">
              <a href="/" className="hover:text-zinc-200">
                ← All lessons
              </a>
              <a href={roadmapUrl()} className="hover:text-zinc-200">
                Roadmap
              </a>
            </motion.span>
          )}
        </AnimatePresence>
        <button
          type="button"
          onClick={onToggle}
          aria-label={open ? "Hide lesson list" : "Show lesson list"}
          className="grid min-h-8 min-w-8 place-items-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-50"
        >
          {open ? <ChevronsLeft size={16} /> : <ChevronsRight size={16} />}
          {!open && <span className="text-[10.5px] font-medium">Lessons</span>}
        </button>
      </div>

      <div className={open ? "px-3 pb-3" : "flex justify-center pb-2"}>
        <SearchButton look={open ? "field" : "icon"} onSelect={onSelect} className={open ? "w-full" : ""} />
      </div>

      {open && (
        <LayoutGroup id="track-tabs">
          <div className="mx-3 mb-3 flex rounded-xl bg-zinc-900/80 p-1" role="tablist" aria-label="Track">
            {TRACKS.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={track === t}
                onClick={() => pick(t)}
                title={TRACK_META[t].label}
                className="relative z-0 flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11.5px] font-semibold"
                style={{ color: track === t ? "var(--color-zinc-50)" : "var(--color-zinc-500)" }}
              >
                {track === t && <motion.span layoutId="trackTab" transition={SPRING} className="absolute inset-0 -z-10 rounded-lg bg-zinc-800" />}
                {TRACK_META[t].short}
                <span className="font-mono text-[10px] font-normal text-zinc-500">{countIn(t)}</span>
              </button>
            ))}
          </div>
        </LayoutGroup>
      )}

      <nav className="scroll-thin flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-2 pb-4" aria-label={TRACK_META[track].label}>
        {CATEGORIES.filter((cat) => CATEGORY_META[cat].track === track).map((cat) => {
          const meta = CATEGORY_META[cat];
          const items = LESSONS.filter((p) => p.category === cat);
          return (
            <div key={cat}>
              <div className="mb-1.5 flex h-5 items-center gap-2 px-2">
                <span className="size-1.5 shrink-0 rounded-full" style={{ background: meta.color, boxShadow: `0 0 8px ${meta.color}` }} />
                {open && <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em]" style={{ color: ink(meta.color) }}>{meta.label}</span>}
              </div>
              <div className="space-y-1">
                {items.map((p) => {
                  const active = p.id === current;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelect(p.id)}
                      title={p.name}
                      aria-current={active ? "true" : undefined}
                      aria-label={open ? undefined : p.name}
                      className="group relative flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left"
                    >
                      {active && (
                        <motion.span
                          layoutId="activePatternCard"
                          transition={SPRING}
                          className="absolute inset-0 rounded-xl"
                          style={{
                            background: `linear-gradient(135deg, ${withAlpha(meta.color, 0.16)}, ${withAlpha(meta.color, 0.03)})`,
                            boxShadow: `inset 0 0 0 1px ${withAlpha(meta.color, 0.45)}, 0 0 24px -10px ${meta.color}`,
                          }}
                        />
                      )}
                      {!active && <span className="absolute inset-0 rounded-xl opacity-0 transition-opacity group-hover:bg-zinc-900 group-hover:opacity-100" />}
                      {open ? (
                        <>
                          <span className="relative min-w-0 flex-1">
                            <span className={`block text-[13px] font-medium ${active ? "text-zinc-50" : "text-zinc-300"}`}>
                              {p.name}
                              {done.has(p.id) && <Check size={13} className="ml-1.5 inline text-emerald-400 light:text-emerald-600" aria-label="Done" />}
                            </span>
                            <span className="block truncate text-[11px] text-zinc-500">{p.tagline}</span>
                          </span>
                          <span className="relative rounded-lg border border-zinc-800/80 bg-zinc-950/80">
                            <MiniPreview preview={p.preview} color={meta.color} active={active} />
                          </span>
                        </>
                      ) : (
                        <span
                          className="relative grid size-8 place-items-center rounded-lg font-mono text-[11px] font-semibold"
                          style={{ color: active ? ink(meta.color) : "var(--color-zinc-400)" }}
                        >
                          {p.name.slice(0, 2)}
                          {done.has(p.id) && <span className="absolute right-0 top-0 size-1.5 rounded-full bg-emerald-400" />}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={SPRING}
            className="border-t border-zinc-800/80 px-4 py-3"
          >
            <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              <Keyboard size={12} /> Shortcuts
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
              {SHORTCUTS.map(([keys, label]) => (
                <div key={keys} className="contents">
                  <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-px text-center font-mono text-[10px] text-zinc-300">{keys}</kbd>
                  <span className="text-[11px] text-zinc-500">{label}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  );
}
