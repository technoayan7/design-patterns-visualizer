import { AnimatePresence, motion } from "framer-motion";
import { SPRING, ink, toneColor, withAlpha } from "../../lib/theme";
import { propLines } from "../../patterns/layout";
import type { NodeProp } from "../../patterns/types";
import { useStage } from "./flowTypes";

/** The values inside a box. A value that changes flashes once. */
export function PropRows({ kind, props, color }: { kind: "uml" | "infra"; props: NodeProp[]; color: string }) {
  const { accent } = useStage();
  return (
    <AnimatePresence initial={false}>
      {props.map((p) => {
        const toned = p.tone ? toneColor(p.tone, accent) : undefined;
        const stacked = propLines(kind, p) > 0;
        return (
          <motion.div
            key={p.key}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={SPRING}
            className={stacked ? "" : "flex items-center justify-between gap-2"}
          >
            <span className="block shrink-0 text-zinc-400">{p.key}</span>
            <span className="relative block min-w-0 overflow-hidden">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={p.value}
                  initial={{ opacity: 0, y: -8, backgroundColor: withAlpha(toned ?? color, 0.6) }}
                  animate={{ opacity: 1, y: 0, backgroundColor: withAlpha(toned ?? color, 0) }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.6, ease: "easeOut", backgroundColor: { duration: 1.4, ease: "easeOut" } }}
                  className={`block rounded px-1 text-right ${stacked ? "break-words" : "truncate"}`}
                  style={{ color: toned ? ink(toned) : "var(--color-zinc-100)" }}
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
  );
}
