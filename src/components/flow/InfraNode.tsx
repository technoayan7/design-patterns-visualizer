import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { SPRING, TONE_COLOR, ink, toneColor, withAlpha } from "../../lib/theme";
import { INFRA_W, propLines } from "../../patterns/layout";
import { ICONS } from "./icons";
import { Handles } from "./Handles";
import { useStage, type InfraFlowNode } from "./flowTypes";

const STATUS_LABEL = { up: "healthy", busy: "busy", down: "down" } as const;
const STATUS_COLOR = { up: TONE_COLOR.success, busy: TONE_COLOR.warning, down: TONE_COLOR.danger } as const;

/** Load bar colour: calm → busy → overloaded. */
function loadColor(load: number, accent: string): string {
  if (load >= 0.85) return TONE_COLOR.danger;
  if (load >= 0.6) return TONE_COLOR.warning;
  return accent;
}

/**
 * A piece of infrastructure: icon tile, role caption, title, a health dot, optional
 * key/value readouts and a load bar. A "down" box greys out and shows a cross.
 */
function InfraNodeImpl({ data }: NodeProps<InfraFlowNode>) {
  const { accent } = useStage();
  const down = data.status === "down";
  const color = down ? TONE_COLOR.danger : data.tone ? toneColor(data.tone, accent) : accent;
  const Icon = ICONS[data.icon];
  const isActive = data.emphasis === "active" && !down;
  const isDim = data.emphasis === "dim";
  const ghost = !!data.ghost;

  const border = down ? withAlpha(color, 0.6) : ghost ? withAlpha(color, 0.45) : isActive ? withAlpha(color, 0.85) : "var(--node-border)";
  const shadow = isActive
    ? `0 0 0 1px ${withAlpha(color, 0.5)}, 0 0 26px -2px ${withAlpha(color, 0.5)}, var(--shadow-card)`
    : "var(--shadow-card)";

  return (
    <>
      <motion.div
        initial={{ opacity: 0, scale: 0.6, y: 18 }}
        animate={{ opacity: isDim ? 0.6 : ghost ? 0.6 : down ? 0.7 : 1, scale: isActive ? 1.04 : 1, y: 0 }}
        transition={SPRING}
        className="relative rounded-2xl bg-zinc-900/85 backdrop-blur-md"
        style={{ width: INFRA_W, border: `1px ${ghost ? "dashed" : "solid"} ${border}`, boxShadow: shadow, filter: down ? "grayscale(0.7)" : undefined }}
      >
        <div
          className="absolute inset-x-4 top-0 h-px"
          style={{ background: `linear-gradient(90deg, transparent, ${withAlpha(color, isActive ? 0.9 : 0.35)}, transparent)` }}
        />

        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <div
            className="relative grid size-9 shrink-0 place-items-center rounded-xl"
            style={{ background: withAlpha(color, 0.14), border: `1px solid ${withAlpha(color, 0.35)}` }}
          >
            <Icon size={17} color={ink(color)} strokeWidth={2} />
            <AnimatePresence>
              {down && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  transition={SPRING}
                  className="absolute -right-1.5 -top-1.5 grid size-4 place-items-center rounded-full"
                  style={{ background: TONE_COLOR.danger }}
                >
                  <X size={11} color="#fff" strokeWidth={3} />
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <div className="min-w-0 flex-1">
            {/* The status shares the caption's row, so the title gets the full width. */}
            <div className="flex items-start justify-between gap-2">
              <div className="line-clamp-2 min-w-0 text-[12px] leading-[1.2] first-letter:uppercase" style={{ color: ink(color) }}>
                {data.caption}
              </div>
              {data.status && (
                <span
                  className="flex shrink-0 items-center gap-1 rounded-full font-mono text-[11px] font-semibold uppercase leading-[14px]"
                  style={{ color: ink(STATUS_COLOR[data.status]) }}
                  title={STATUS_LABEL[data.status]}
                >
                  <motion.span
                    className="size-2 rounded-full"
                    style={{ background: STATUS_COLOR[data.status], boxShadow: `0 0 8px ${STATUS_COLOR[data.status]}` }}
                    animate={data.status === "down" ? { opacity: 1 } : { opacity: [1, 0.35, 1] }}
                    transition={{ duration: 1.6, repeat: data.status === "down" ? 0 : Infinity }}
                  />
                  {/* "healthy" is the normal case: a green dot says it; spell out only the exceptions. */}
                  {data.status === "up" ? <span className="sr-only">{STATUS_LABEL.up}</span> : STATUS_LABEL[data.status]}
                </span>
              )}
            </div>
            <div className="truncate text-[15px] font-semibold leading-tight text-zinc-100">{data.title}</div>
          </div>
        </div>

        {data.props.length > 0 && (
          <div className="space-y-0.5 border-t border-zinc-800/70 px-3 py-2 font-mono text-[12px]">
            <AnimatePresence initial={false}>
              {data.props.map((p) => {
                const toned = p.tone ? toneColor(p.tone, accent) : undefined;
                return (
                  <motion.div
                    key={p.key}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0 }}
                    transition={SPRING}
                    className={propLines("infra", p) ? "" : "flex items-center justify-between gap-2"}
                  >
                    <span className="block shrink-0 text-zinc-400">{p.key}</span>
                    <span className="relative block min-w-0 overflow-hidden">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                          key={p.value}
                          initial={{ opacity: 0, y: -8, backgroundColor: withAlpha(toned ?? color, 0.45) }}
                          animate={{ opacity: 1, y: 0, backgroundColor: withAlpha(color, 0) }}
                          exit={{ opacity: 0, y: 8 }}
                          transition={{ duration: 0.6, ease: "easeOut" }}
                          className={`block rounded px-1 text-right ${propLines("infra", p) ? "break-words" : "truncate"}`}
                          style={{ color: toned ? ink(toned) : "var(--color-zinc-200)" }}
                          title={p.value}
                        >
                          {p.value}
                        </motion.span>
                      </AnimatePresence>
                    </span>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}

        {data.load !== undefined && (
          <div className="px-3 pb-2.5">
            <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800" aria-label={`load ${Math.round(data.load * 100)}%`}>
              <motion.div
                className="h-full rounded-full"
                initial={false}
                animate={{ width: `${Math.max(3, Math.min(1, data.load) * 100)}%`, backgroundColor: loadColor(data.load, color) }}
                transition={SPRING}
              />
            </div>
          </div>
        )}
      </motion.div>
      <Handles />
    </>
  );
}

export const InfraNode = memo(InfraNodeImpl);
