import { AnimatePresence, motion } from "framer-motion";
import { ChevronsLeft, ChevronsRight, Keyboard } from "lucide-react";
import { CATEGORY_META, SPRING, withAlpha } from "../../lib/theme";
import { CATEGORIES, PATTERNS } from "../../patterns";
import type { PatternId } from "../../patterns/types";
import { MiniPreview } from "./MiniPreview";

interface Props {
  open: boolean;
  onToggle: () => void;
  current: PatternId;
  onSelect: (id: PatternId) => void;
  /** Small screens: slide over the stage and close after picking. */
  overlay?: boolean;
}

const SHORTCUTS: Array<[string, string]> = [
  ["↑ ↓", "switch pattern"],
  ["Space", "play / pause"],
  ["← →", "step"],
  ["R", "reset"],
  ["A", "anti-pattern"],
  ["T", "light / dark"],
  ["S", "split compare"],
  ["Q", "quiz mode"],
  ["F", "refactor walkthrough"],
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

function DrawerBody({ open, onToggle, current, onSelect }: Props) {
  return (
    <motion.aside
      animate={{ width: open ? 288 : 64 }}
      initial={false}
      transition={SPRING}
      aria-label="Pattern library"
      className="relative flex h-full shrink-0 flex-col overflow-hidden border-r border-zinc-800/80 bg-zinc-950/95 backdrop-blur-md"
    >
      <div className="flex items-center justify-between px-3 pb-2 pt-3">
        <AnimatePresence initial={false}>
          {open && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pl-1 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500"
            >
              Pattern library
            </motion.span>
          )}
        </AnimatePresence>
        <button
          type="button"
          onClick={onToggle}
          aria-label={open ? "Collapse drawer" : "Expand drawer"}
          className="grid size-8 place-items-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-50"
        >
          {open ? <ChevronsLeft size={16} /> : <ChevronsRight size={16} />}
        </button>
      </div>

      <nav className="scroll-thin flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-2 pb-4">
        {CATEGORIES.map((cat) => {
          const meta = CATEGORY_META[cat];
          const items = PATTERNS.filter((p) => p.category === cat);
          return (
            <div key={cat}>
              <div className="mb-1.5 flex h-5 items-center gap-2 px-2">
                <span className="size-1.5 shrink-0 rounded-full" style={{ background: meta.color, boxShadow: `0 0 8px ${meta.color}` }} />
                {open && <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em]" style={{ color: meta.color }}>{meta.label}</span>}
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
                            <span className={`block text-[13px] font-medium ${active ? "text-zinc-50" : "text-zinc-300"}`}>{p.name}</span>
                            <span className="block truncate text-[11px] text-zinc-500">{p.tagline}</span>
                          </span>
                          <span className="relative rounded-lg border border-zinc-800/80 bg-zinc-950/80">
                            <MiniPreview preview={p.preview} color={meta.color} active={active} />
                          </span>
                        </>
                      ) : (
                        <span
                          className="relative grid size-8 place-items-center rounded-lg font-mono text-[11px] font-semibold"
                          style={{ color: active ? meta.color : "var(--color-zinc-400)" }}
                        >
                          {p.name.slice(0, 2)}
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
