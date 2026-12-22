import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { AnimatePresence, motion } from "framer-motion";
import { Package } from "lucide-react";
import { SPRING, ink, withAlpha } from "../../lib/theme";
import { Handles } from "./Handles";
import { useStage, type PayloadFlowNode } from "./flowTypes";

const BAND = 18;
const CORE_W = 236;
const CORE_H = 46;

function Flash({ value, color }: { value: string; color: string }) {
  return (
    <span className="relative inline-flex overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ opacity: 0, y: -8, backgroundColor: withAlpha(color, 0.5) }}
          animate={{ opacity: 1, y: 0, backgroundColor: withAlpha(color, 0) }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.55 }}
          className="rounded px-1"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Russian-doll payload: every decorator adds a concentric ring. Rings are flat,
 * keyed siblings (not nested DOM) so insertions animate their inset smoothly.
 */
function PayloadNodeImpl({ data }: NodeProps<PayloadFlowNode>) {
  const { accent } = useStage();
  const n = data.layers.length;
  const width = CORE_W + n * BAND * 2;
  const height = CORE_H + n * BAND * 2;
  const isActive = data.emphasis === "active";

  return (
    <>
      <motion.div
        initial={{ opacity: 0, scale: 0.7 }}
        animate={{ opacity: data.emphasis === "dim" ? 0.6 : 1, scale: 1 }}
        transition={SPRING}
        className="rounded-2xl border bg-zinc-900/80 p-3 backdrop-blur-md"
        style={{
          borderColor: isActive ? withAlpha(accent, 0.7) : "var(--node-border)",
          boxShadow: isActive ? `0 0 32px -6px ${withAlpha(accent, 0.6)}, var(--shadow-card)` : "var(--shadow-card)",
        }}
      >
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Package size={14} color={ink(accent)} />
            <span className="text-[14px] font-semibold text-zinc-100">{data.title}</span>
          </div>
          <span className="font-mono text-[11.5px] text-zinc-500">{n} layer{n === 1 ? "" : "s"}</span>
        </div>

        <motion.div className="relative" animate={{ width, height }} initial={false} transition={SPRING}>
          <AnimatePresence>
            {data.layers.map((layer, i) => {
              const inset = i * BAND;
              return (
                <motion.div
                  key={layer.id}
                  initial={{ opacity: 0, scale: 1.12, top: inset, left: inset, right: inset, bottom: inset }}
                  animate={{ opacity: 1, scale: 1, top: inset, left: inset, right: inset, bottom: inset }}
                  exit={{ opacity: 0, scale: 1.08 }}
                  transition={SPRING}
                  className="absolute rounded-xl"
                  style={{
                    border: `1px solid ${withAlpha(layer.color, 0.75)}`,
                    background: withAlpha(layer.color, 0.07),
                    boxShadow: `inset 0 0 14px ${withAlpha(layer.color, 0.18)}, 0 0 12px -4px ${withAlpha(layer.color, 0.5)}`,
                  }}
                >
                  <span
                    className="absolute left-2 top-[2px] font-mono text-[11px] font-semibold tracking-wider"
                    style={{ color: ink(layer.color) }}
                  >
                    {layer.label}
                  </span>
                </motion.div>
              );
            })}
          </AnimatePresence>
          <motion.div
            initial={false}
            animate={{ top: n * BAND, left: n * BAND, right: n * BAND, bottom: n * BAND }}
            transition={SPRING}
            className="absolute grid place-items-center rounded-lg border border-zinc-700/80 bg-zinc-950/90 px-2"
          >
            <code className="truncate font-mono text-[11.5px] text-emerald-300/90 light:text-emerald-700">{data.core}</code>
          </motion.div>
        </motion.div>

        <div className="mt-2.5 flex items-center justify-between font-mono text-[11.5px] text-zinc-400">
          <span>
            size <span className="text-zinc-100"><Flash value={data.size} color={accent} /></span>
          </span>
          <span>
            fnv1a <span className="text-zinc-100"><Flash value={data.hash} color={accent} /></span>
          </span>
        </div>
      </motion.div>
      <Handles />
    </>
  );
}

export const PayloadNode = memo(PayloadNodeImpl);
