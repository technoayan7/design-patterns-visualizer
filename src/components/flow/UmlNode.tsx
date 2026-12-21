import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { AnimatePresence, motion } from "framer-motion";
import { SPRING, toneColor, withAlpha } from "../../lib/theme";
import type { Stereotype } from "../../patterns/types";
import { ICONS } from "./icons";
import { Handles } from "./Handles";
import { useStage, type UmlFlowNode } from "./flowTypes";

const STEREOTYPE_LABEL: Record<Stereotype, string> = {
  class: "class",
  interface: "«interface»",
  abstract: "«abstract»",
  client: "client",
  singleton: "«singleton»",
  external: "external system",
  god: "god object",
};

function UmlNodeImpl({ id, data }: NodeProps<UmlFlowNode>) {
  const { accent } = useStage();
  const color = data.tone ? toneColor(data.tone, accent) : accent;
  const Icon = ICONS[data.icon];
  const isActive = data.emphasis === "active";
  const isDim = data.emphasis === "dim";
  const ghost = !!data.ghost;

  const border = ghost ? withAlpha(color, 0.45) : isActive ? withAlpha(color, 0.85) : "var(--node-border)";
  const shadow = isActive
    ? `0 0 0 1px ${withAlpha(color, 0.5)}, 0 0 28px -2px ${withAlpha(color, 0.55)}, var(--shadow-card)`
    : "var(--shadow-card)";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.6, y: 18 }}
      animate={{ opacity: isDim ? 0.45 : ghost ? 0.62 : 1, scale: isActive ? 1.03 : 1, y: 0 }}
      transition={SPRING}
      className="relative w-[244px] rounded-xl bg-zinc-900/80 backdrop-blur-md"
      style={{ border: `1px ${ghost ? "dashed" : "solid"} ${border}`, boxShadow: shadow }}
    >
      {data.glow && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -inset-4 -z-10 rounded-3xl"
          style={{ background: `radial-gradient(closest-side, ${withAlpha(color, 0.45)}, transparent)` }}
          animate={{ opacity: [0.45, 0.95, 0.45], scale: [0.96, 1.05, 0.96] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
      <Handles />

      {/* top accent hairline */}
      <div
        className="absolute inset-x-3 top-0 h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${withAlpha(color, isActive ? 0.9 : 0.35)}, transparent)` }}
      />

      <div className="flex items-center gap-2.5 border-b border-zinc-800/80 px-3 pb-2.5 pt-3">
        <div
          className="grid size-8 shrink-0 place-items-center rounded-lg"
          style={{ background: withAlpha(color, 0.12), border: `1px solid ${withAlpha(color, 0.3)}` }}
        >
          <Icon size={15} color={color} strokeWidth={2} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.08em]" style={{ color: withAlpha(color, 0.9) }}>
            {STEREOTYPE_LABEL[data.stereotype]}
          </div>
          <div className="truncate text-[13px] font-semibold leading-tight text-zinc-100">{data.title}</div>
        </div>
        <AnimatePresence>
          {data.role && (
            <motion.span
              key={data.role}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={SPRING}
              className="rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide"
              style={{ background: withAlpha(color, 0.16), color }}
            >
              {data.role}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {data.note && <div className="px-3 pt-1.5 text-[10px] italic text-zinc-500">{data.note}</div>}

      {data.props.length > 0 && (
        <div className="space-y-0.5 px-3 py-2 font-mono text-[10.5px]">
          <AnimatePresence initial={false}>
            {data.props.map((p) => {
              const toned = p.tone ? toneColor(p.tone, accent) : undefined;
              return (
                <motion.div
                  key={p.key}
                  layout="position"
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={SPRING}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="shrink-0 text-zinc-500">{p.key}</span>
                  <span className="relative min-w-0 overflow-hidden">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={p.value}
                        initial={{ opacity: 0, y: -8, backgroundColor: withAlpha(toned ?? color, 0.45) }}
                        animate={{ opacity: 1, y: 0, backgroundColor: withAlpha(color, 0) }}
                        exit={{ opacity: 0, y: 8 }}
                        transition={{ duration: 0.6, ease: "easeOut" }}
                        className="block truncate rounded px-1 text-right"
                        style={{ color: toned ?? "var(--color-zinc-200)" }}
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

      {data.methods.length > 0 && (
        <div className="flex flex-wrap gap-1 border-t border-zinc-800/60 px-3 pb-3 pt-2">
          {data.methods.map((m) => {
            const on = data.activeMethod === m;
            return (
              <span
                key={m}
                className="relative rounded-md px-1.5 py-0.5 font-mono text-[10px]"
                style={{ color: on ? color : "var(--color-zinc-400)" }}
              >
                {on && (
                  <motion.span
                    layoutId={`method-pill-${id}`}
                    transition={SPRING}
                    className="absolute inset-0 rounded-md"
                    style={{ background: withAlpha(color, 0.16), boxShadow: `inset 0 0 0 1px ${withAlpha(color, 0.55)}` }}
                  />
                )}
                {!on && <span className="absolute inset-0 rounded-md bg-zinc-800/60" />}
                <span className="relative">{m}</span>
              </span>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}

export const UmlNode = memo(UmlNodeImpl);
