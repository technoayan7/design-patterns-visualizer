import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { AnimatePresence, motion } from "framer-motion";
import { SPRING, TONE_COLOR, ink, toneColor, withAlpha } from "../../lib/theme";
import { STACK, stackGap } from "../../patterns/layout";
import type { LayerState } from "../../patterns/types";
import { ICONS } from "./icons";
import { Handles } from "./Handles";
import { useStage, type StackFlowNode } from "./flowTypes";

/** Plane footprint before the isometric tilt; the tilt makes it ~1.1× wider and half as tall. */
const PLANE_W = 150;
const PLANE_H = 150;
const TILT = "rotateX(60deg) rotateZ(-45deg)";

const STATE_STYLE: Record<LayerState, { label: string; color?: string }> = {
  cached: { label: "cached", color: TONE_COLOR.success },
  rebuilt: { label: "rebuilt", color: TONE_COLOR.warning },
  new: { label: "new", color: "#38bdf8" },
  removed: { label: "removed", color: TONE_COLOR.danger },
  idle: { label: "" },
};

/**
 * A 2.5D stack of tilted planes (Docker image layers, hardware → OS → app). The first layer
 * sits at the bottom. `spread` animates the planes apart; `focus` lifts and lights one plane.
 * Labels stay flat on the right so they remain readable.
 */
function StackNodeImpl({ data }: NodeProps<StackFlowNode>) {
  const { accent } = useStage();
  const color = data.tone ? toneColor(data.tone, accent) : accent;
  const Icon = ICONS[data.icon];
  const n = data.layers.length;
  const gap = stackGap(data.spread);
  const stackH = STACK.plane + Math.max(0, n - 1) * gap;
  const isDim = data.emphasis === "dim";

  return (
    <>
      <motion.div
        initial={{ opacity: 0, scale: 0.7, y: 18 }}
        animate={{ opacity: isDim ? 0.6 : 1, scale: 1, y: 0 }}
        transition={SPRING}
        className="relative rounded-2xl border bg-zinc-900/60 backdrop-blur-md"
        style={{ width: STACK.w, borderColor: data.emphasis === "active" ? withAlpha(color, 0.6) : "var(--node-border)", boxShadow: "var(--shadow-card)" }}
      >
        <div className="flex items-center gap-2.5 px-3" style={{ height: STACK.head }}>
          <div className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: withAlpha(color, 0.14), border: `1px solid ${withAlpha(color, 0.35)}` }}>
            <Icon size={15} color={ink(color)} />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[12px] leading-[1.2] first-letter:uppercase" style={{ color: ink(color) }}>
              {data.caption}
            </div>
            <div className="truncate text-[15px] font-semibold leading-tight text-zinc-100">{data.title}</div>
          </div>
        </div>

        <motion.div className="relative" initial={false} animate={{ height: stackH + 12 }} transition={SPRING}>
          {data.layers.map((layer, i) => {
            const state = STATE_STYLE[layer.state ?? "idle"];
            const tint = state.color ?? color;
            const focused = data.focus === layer.id;
            const removed = layer.state === "removed";
            // Bottom layer lowest; each layer above sits `gap` higher. Focus lifts a plane a little.
            const top = stackH - STACK.plane - i * gap - (focused ? 8 : 0);
            return (
              <motion.div
                key={layer.id}
                className="absolute left-0"
                style={{ width: STACK.w, height: STACK.plane, zIndex: i + 1 }}
                initial={false}
                animate={{ top, opacity: removed ? 0.35 : 1 }}
                transition={SPRING}
              >
                {/* The tilted plane */}
                <div className="absolute" style={{ left: 14, top: (STACK.plane - PLANE_H) / 2, width: PLANE_W, height: PLANE_H, transform: TILT }}>
                  <motion.div
                    className="h-full w-full rounded-xl"
                    initial={false}
                    animate={{
                      background: `linear-gradient(135deg, ${withAlpha(tint, focused ? 0.55 : 0.28)}, ${withAlpha(tint, focused ? 0.25 : 0.08)})`,
                      borderColor: withAlpha(tint, focused ? 0.95 : 0.5),
                      boxShadow: focused ? `0 0 28px ${withAlpha(tint, 0.6)}` : `0 6px 14px rgba(0,0,0,0.25)`,
                    }}
                    transition={{ duration: 0.4 }}
                    style={{ borderWidth: 1.5, borderStyle: removed ? "dashed" : "solid" }}
                  />
                </div>
                {/* Flat label on the right, pointing at the plane's centre */}
                <div className="absolute flex items-center gap-1.5" style={{ left: 206, top: STACK.plane / 2 - 10, right: 10 }}>
                  <span className="h-px w-3 shrink-0" style={{ background: withAlpha(tint, 0.6) }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold leading-tight" style={{ color: focused ? ink(tint) : "var(--color-zinc-200)" }}>
                      {layer.label}
                    </span>
                    <span className="flex items-center gap-1 truncate font-mono text-[11px] text-zinc-500">
                      {layer.detail}
                      <AnimatePresence mode="popLayout">
                        {state.label && (
                          <motion.span
                            key={state.label}
                            initial={{ opacity: 0, scale: 0.7 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0 }}
                            className="rounded px-1 font-semibold uppercase"
                            style={{ color: ink(tint), background: withAlpha(tint, 0.14) }}
                          >
                            {state.label}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </span>
                  </span>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </motion.div>
      <Handles />
    </>
  );
}

export const StackNode = memo(StackNodeImpl);
