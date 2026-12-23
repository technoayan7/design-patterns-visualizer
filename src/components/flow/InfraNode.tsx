import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { partColor } from "../../lib/night";
import { SPRING, TONE_COLOR, ink, toneColor, withAlpha } from "../../lib/theme";
import { INFRA_W } from "../../patterns/layout";
import { Machine } from "../night/Machine";
import { Handles } from "./Handles";
import { PropRows } from "./PropRows";
import { Shell } from "./Shell";
import { useStage, type InfraFlowNode } from "./flowTypes";
import { useArrived, useWake } from "./wake";

const STATUS_LABEL = { up: "healthy", busy: "busy", down: "down" } as const;
const STATUS_COLOR = { up: TONE_COLOR.success, busy: TONE_COLOR.warning, down: TONE_COLOR.danger } as const;

/** Load bar colour: calm → busy → overloaded. */
function loadColor(load: number, accent: string): string {
  if (load >= 0.85) return TONE_COLOR.danger;
  if (load >= 0.6) return TONE_COLOR.warning;
  return accent;
}

/** A part of a running system: a server, a database, a queue. */
function InfraNodeImpl({ data }: NodeProps<InfraFlowNode>) {
  const { accent, anti } = useStage();
  const wake = useWake(data.arrival);
  const { props, load, status } = useArrived(data, wake);
  const down = status === "down";
  const color = down ? TONE_COLOR.danger : data.tone ? toneColor(data.tone, accent) : anti ? accent : partColor(data.icon);
  const on = data.emphasis === "active" && !down;

  return (
    <>
      <Shell color={color} emphasis={data.emphasis} arrival={data.arrival} wake={wake} width={INFRA_W} ghost={data.ghost} down={down}>
        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <Machine icon={data.icon} color={color} on={on} wake={wake}>
            <AnimatePresence>
              {down && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  transition={SPRING}
                  className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full"
                  style={{ background: TONE_COLOR.danger }}
                >
                  <X size={11} color="#fff" strokeWidth={3} />
                </motion.span>
              )}
            </AnimatePresence>
          </Machine>
          <div className="min-w-0 flex-1">
            {/* The status shares the caption's row, so the title gets the full width. */}
            <div className="flex items-start justify-between gap-2">
              <div className="line-clamp-2 min-w-0 text-[12px] leading-[1.2] first-letter:uppercase" style={{ color: ink(color) }}>
                {data.caption}
              </div>
              {status && (
                <span
                  className="flex shrink-0 items-center gap-1 rounded-full font-mono text-[11px] font-semibold uppercase leading-[14px]"
                  style={{ color: ink(STATUS_COLOR[status]) }}
                  title={STATUS_LABEL[status]}
                >
                  <span className={`size-2 rounded-full ${down ? "" : "alive"}`} style={{ background: STATUS_COLOR[status], boxShadow: `0 0 10px 1px ${STATUS_COLOR[status]}` }} />
                  {/* "healthy" is the normal case: a green dot says it; spell out only the exceptions. */}
                  {status === "up" ? <span className="sr-only">{STATUS_LABEL.up}</span> : STATUS_LABEL[status]}
                </span>
              )}
            </div>
            <div className="truncate text-[15px] font-semibold leading-tight text-zinc-50">{data.title}</div>
          </div>
        </div>

        {props.length > 0 && (
          <div className="space-y-0.5 border-t px-3 py-2 font-mono text-[12px]" style={{ borderColor: withAlpha(color, 0.18) }}>
            <PropRows kind="infra" props={props} color={color} />
          </div>
        )}

        {load !== undefined && (
          <div className="px-3 pb-2.5">
            <div className="h-1.5 rounded-full bg-zinc-800" aria-label={`load ${Math.round(load * 100)}%`}>
              <motion.div
                className={`h-full rounded-full ${on ? "load-flow" : ""}`}
                initial={false}
                animate={{ width: `${Math.max(3, Math.min(1, load) * 100)}%`, backgroundColor: loadColor(load, color) }}
                transition={SPRING}
                style={{ boxShadow: on ? `0 0 12px ${withAlpha(loadColor(load, color), 0.8)}` : undefined }}
              />
            </div>
          </div>
        )}
      </Shell>
      <Handles />
    </>
  );
}

export const InfraNode = memo(InfraNodeImpl);
