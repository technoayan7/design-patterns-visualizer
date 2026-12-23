import type { CSSProperties, ReactNode } from "react";
import { motion } from "framer-motion";
import { NIGHT_PLATE } from "../../lib/night";
import { SPRING, withAlpha } from "../../lib/theme";
import type { Arrival, Emphasis } from "./flowTypes";

/** Boxes this step is not about. Still easy to read. */
const DIM = 0.7;

interface Props {
  color: string;
  emphasis: Emphasis;
  arrival?: Arrival;
  wake: number;
  width?: number;
  ghost?: boolean;
  down?: boolean;
  className?: string;
  children: ReactNode;
}

/** A glass plate that lights up when it's at work. When a light arrives, it runs once round the edge. */
export function Shell({ color, emphasis, arrival, wake, width, ghost, down, className = "rounded-2xl", children }: Props) {
  const on = emphasis === "active" && !down;
  const edge = down ? 0.6 : on ? 0.95 : ghost ? 0.45 : 0.32;
  const style: CSSProperties = {
    width,
    border: `1.5px ${ghost ? "dashed" : "solid"} ${withAlpha(color, edge)}`,
    background: `linear-gradient(180deg, ${withAlpha(color, on ? 0.24 : 0.11)}, ${withAlpha(color, on ? 0.05 : 0.02)} 62%), ${NIGHT_PLATE}`,
    boxShadow: on ? `0 0 0 5px ${withAlpha(color, 0.1)}, 0 0 30px ${withAlpha(color, 0.42)}, 0 0 90px ${withAlpha(color, 0.26)}` : "0 14px 34px -18px rgb(0 0 0 / 0.8)",
    filter: down ? "grayscale(0.7)" : undefined,
    // It lights up when the light arrives, not before.
    transition: `border-color 260ms ${on ? wake : 0}ms, box-shadow 420ms ${on ? wake : 0}ms`,
  };
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.6, y: 18 }}
      animate={{ opacity: emphasis === "dim" || ghost ? DIM : down ? 0.75 : 1, scale: on ? 1.03 : 1, y: 0 }}
      transition={{ ...SPRING, scale: { ...SPRING, delay: on ? wake / 1000 : 0 } }}
      className={`relative ${className}`}
      style={style}
    >
      {on && arrival && <span key={arrival.key} aria-hidden className="sweep" style={{ "--c": color, "--wake": `${wake}ms` } as CSSProperties} />}
      {children}
    </motion.div>
  );
}
