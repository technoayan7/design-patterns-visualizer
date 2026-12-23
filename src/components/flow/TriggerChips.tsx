import { motion } from "framer-motion";
import { Plus, Zap } from "lucide-react";
import { SPRING, ink, withAlpha } from "../../lib/theme";
import type { Control, PatternConfig } from "../../patterns/types";
import { ICONS } from "./icons";

interface Props {
  controls: Control[];
  config: PatternConfig;
  accent: string;
  onChange: (config: PatternConfig) => void;
  patternId: string;
}

export function TriggerChips({ controls, config, accent, onChange, patternId }: Props) {
  if (controls.length === 0) return null;

  return (
    <motion.div
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={SPRING}
      className="glass pointer-events-auto flex max-w-full items-center gap-1.5 rounded-2xl px-2 py-1.5 max-sm:scroll-thin max-sm:overflow-x-auto sm:flex-wrap sm:justify-center sideways:scroll-thin sideways:flex-nowrap sideways:justify-start sideways:overflow-x-auto sideways:py-1 [&>*]:shrink-0 [&_button]:whitespace-nowrap"
    >
      <span className="flex items-center gap-1 pl-1 pr-1 text-[12.5px] font-medium text-zinc-400">
        <Zap size={13} color={ink(accent)} /> Try it
      </span>
      {controls.map((control, ci) => {
        if (control.type === "toggle") {
          const on = config[control.key] !== false;
          const Icon = ICONS[control.icon];
          return (
            <motion.button
              key={`${control.key}-${ci}`}
              type="button"
              whileTap={{ scale: 0.93 }}
              transition={SPRING}
              onClick={() => onChange({ ...config, [control.key]: !on })}
              className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[12.5px] font-medium transition-colors"
              style={{
                borderColor: on ? withAlpha(accent, 0.55) : "var(--color-zinc-700)",
                background: on ? withAlpha(accent, 0.12) : "transparent",
                color: on ? "var(--color-zinc-50)" : "var(--color-zinc-400)",
              }}
            >
              <Icon size={13} style={{ color: on ? ink(accent) : "var(--color-zinc-500)" }} />
              {control.label}
              <span className="relative ml-0.5 h-3.5 w-6 rounded-full" style={{ background: on ? accent : "var(--color-zinc-700)" }}>
                <motion.span
                  className="absolute top-0.5 size-2.5 rounded-full bg-white"
                  animate={{ left: on ? 12 : 2 }}
                  transition={SPRING}
                />
              </span>
            </motion.button>
          );
        }

        if (control.type === "select") {
          const current = config[control.key];
          return (
            <div key={`${control.key}-${ci}`} className="relative flex rounded-xl border border-zinc-800 bg-zinc-950/50 p-0.5 sm:max-w-full sm:flex-wrap sm:justify-center">
              {control.options.map((opt) => {
                const on = current === opt.value;
                const Icon = ICONS[opt.icon];
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChange({ ...config, [control.key]: opt.value })}
                    className="relative z-0 flex items-center gap-1.5 rounded-[10px] px-2.5 py-1 text-[12.5px] font-medium transition-colors"
                    style={{ color: on ? "var(--color-zinc-50)" : "var(--color-zinc-400)" }}
                  >
                    {on && (
                      <motion.span
                        layoutId={`select-${patternId}-${control.key}`}
                        transition={SPRING}
                        className="absolute inset-0 -z-10 rounded-[10px]"
                        style={{ background: withAlpha(accent, 0.2), boxShadow: `inset 0 0 0 1px ${withAlpha(accent, 0.6)}` }}
                      />
                    )}
                    <Icon size={13} style={{ color: on ? ink(accent) : "var(--color-zinc-500)" }} />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          );
        }

        if (control.type === "append") {
          const list = Array.isArray(config[control.key]) ? (config[control.key] as string[]) : [];
          const full = list.length >= control.max;
          const Icon = ICONS[control.icon];
          return (
            <motion.button
              key={`${control.key}-${control.value}`}
              type="button"
              disabled={full}
              whileTap={{ scale: full ? 1 : 0.9 }}
              whileHover={{ y: full ? 0 : -1 }}
              transition={SPRING}
              onClick={() => onChange({ ...config, [control.key]: [...list, control.value] })}
              className="flex items-center gap-1 rounded-xl border border-zinc-800 px-2.5 py-1 text-[12.5px] font-medium text-zinc-200 transition-colors hover:border-zinc-600 disabled:cursor-not-allowed disabled:opacity-35"
              title={full ? `Full (${control.max} at most)` : `Add ${control.label}`}
            >
              <Plus size={11} color={ink(accent)} />
              <Icon size={13} color={ink(accent)} />
              {control.label}
            </motion.button>
          );
        }

        const Icon = ICONS[control.icon];
        return (
          <motion.button
            key={`${control.key}-reset-${ci}`}
            type="button"
            whileTap={{ scale: 0.9 }}
            transition={SPRING}
            onClick={() => onChange({ ...config, [control.key]: control.to })}
            className="flex items-center gap-1 rounded-xl px-2 py-1 text-[12.5px] text-zinc-500 transition-colors hover:text-zinc-200"
          >
            <Icon size={12} />
            {control.label}
          </motion.button>
        );
      })}
    </motion.div>
  );
}
