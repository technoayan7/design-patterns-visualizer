import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { motion } from "framer-motion";
import { partColor } from "../../lib/night";
import { SPRING, ink, toneColor, withAlpha } from "../../lib/theme";
import { ICONS } from "./icons";
import { useStage, type GroupFlowNode } from "./flowTypes";

/** A labelled, dashed box drawn behind its members (Kafka topic, consumer group, cluster…). */
function GroupNodeImpl({ data, width, height }: NodeProps<GroupFlowNode>) {
  const { accent, anti } = useStage();
  const color = data.tone ? toneColor(data.tone, accent) : data.icon && !anti ? partColor(data.icon) : accent;
  const Icon = data.icon ? ICONS[data.icon] : null;
  const lit = data.emphasis === "active";
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: data.emphasis === "dim" ? 0.5 : 1 }}
      transition={SPRING}
      className="pointer-events-none rounded-3xl"
      style={{
        width,
        height,
        border: `1.5px dashed ${withAlpha(color, lit ? 0.65 : 0.35)}`,
        background: `linear-gradient(180deg, ${withAlpha(color, lit ? 0.12 : 0.05)}, ${withAlpha(color, 0.02)})`,
        boxShadow: lit ? `inset 0 0 50px ${withAlpha(color, 0.12)}, 0 0 40px ${withAlpha(color, 0.1)}` : undefined,
        transition: "width 400ms, height 400ms, border-color 400ms, box-shadow 400ms",
      }}
    >
      <div className="flex items-center gap-1.5 whitespace-nowrap px-4 pt-2.5 font-mono text-[11.5px] font-semibold uppercase tracking-[0.06em]" style={{ color: ink(color) }}>
        {Icon && <Icon size={12} />}
        {data.title}
      </div>
    </motion.div>
  );
}

export const GroupNode = memo(GroupNodeImpl);
