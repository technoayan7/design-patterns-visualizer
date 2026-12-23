import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { AnimatePresence, motion } from "framer-motion";
import { partColor } from "../../lib/night";
import { SPRING, ink, toneColor, withAlpha } from "../../lib/theme";
import { UML_W } from "../../patterns/layout";
import type { Stereotype } from "../../patterns/types";
import { Machine } from "../night/Machine";
import { Handles } from "./Handles";
import { PropRows } from "./PropRows";
import { Shell } from "./Shell";
import { useStage, type UmlFlowNode } from "./flowTypes";
import { useArrived, useWake } from "./wake";

const STEREOTYPE_LABEL: Record<Stereotype, string> = {
  class: "class",
  interface: "«interface»",
  abstract: "«abstract»",
  client: "client",
  singleton: "«singleton»",
  external: "external system",
  god: "does too much",
};

// No layout animations inside boxes: they measure screen positions, so a moving camera throws them off.
function UmlNodeImpl({ data }: NodeProps<UmlFlowNode>) {
  const { accent, anti } = useStage();
  const color = data.tone ? toneColor(data.tone, accent) : anti ? accent : partColor(data.icon);
  const wake = useWake(data.arrival);
  const { props } = useArrived(data, wake);
  const on = data.emphasis === "active";

  return (
    <>
      <Shell color={color} emphasis={data.emphasis} arrival={data.arrival} wake={wake} width={UML_W} ghost={data.ghost} className="rounded-xl">
        {data.glow && (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute -inset-4 -z-10 rounded-3xl"
            style={{ background: `radial-gradient(closest-side, ${withAlpha(color, 0.45)}, transparent)` }}
            animate={{ opacity: [0.45, 0.95, 0.45], scale: [0.96, 1.05, 0.96] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          />
        )}

        <div className="flex items-center gap-2.5 border-b px-3 pb-2.5 pt-3" style={{ borderColor: withAlpha(color, 0.2) }}>
          <Machine icon={data.icon} color={color} on={on} wake={wake} size={32} />
          <div className="min-w-0 flex-1">
            <div className="flex h-[17px] items-center justify-between gap-2">
              <span className="truncate text-[12px]" style={{ color: ink(color) }}>
                <span className="inline-block first-letter:uppercase">{STEREOTYPE_LABEL[data.stereotype]}</span>
              </span>
              <AnimatePresence mode="popLayout">
                {data.role && (
                  <motion.span
                    key={data.role}
                    initial={{ opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.7 }}
                    transition={SPRING}
                    className="shrink-0 rounded-full px-2 text-[11.5px] font-semibold"
                    style={{ background: withAlpha(color, 0.16), color: ink(color) }}
                  >
                    {data.role === "caller" ? "calls" : "is called"}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <div className="truncate text-[15px] font-semibold leading-tight text-zinc-50">{data.title}</div>
          </div>
        </div>

        {data.note && <div className="px-3 pt-1.5 text-[11.5px] italic text-zinc-400">{data.note}</div>}

        {props.length > 0 && (
          <div className="space-y-0.5 px-3 py-2 font-mono text-[12px]">
            <PropRows kind="uml" props={props} color={color} />
          </div>
        )}

        {data.methods.length > 0 && (
          <div className="flex flex-wrap gap-1 border-t px-3 pb-3 pt-2" style={{ borderColor: withAlpha(color, 0.16) }}>
            {data.methods.map((m) => {
              const lit = data.activeMethod === m;
              return (
                <span
                  key={m}
                  className="relative rounded-md px-1.5 py-0.5 font-mono text-[11.5px]"
                  style={{ color: lit ? ink(color) : "var(--color-zinc-400)" }}
                >
                  {lit && (
                    <motion.span
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={SPRING}
                      className="absolute inset-0 rounded-md"
                      style={{ background: withAlpha(color, 0.2), boxShadow: `inset 0 0 0 1px ${withAlpha(color, 0.7)}, 0 0 16px ${withAlpha(color, 0.45)}` }}
                    />
                  )}
                  {!lit && <span className="absolute inset-0 rounded-md bg-zinc-800/60" />}
                  <span className="relative">{m}</span>
                </span>
              );
            })}
          </div>
        )}
      </Shell>
      <Handles />
    </>
  );
}

export const UmlNode = memo(UmlNodeImpl);
