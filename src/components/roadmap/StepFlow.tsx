import { motion } from "framer-motion";
import { ink } from "../../lib/theme";
import type { FlowStep } from "./content";

/** A short procedure drawn as a line of steps: left to right, or top to bottom on small screens. */
export function StepFlow({ steps }: { steps: FlowStep[] }) {
  return (
    <ol className="flex flex-col lg:flex-row">
      {steps.map((s, i) => {
        const Icon = s.icon;
        const next = steps[i + 1];
        const delay = 0.22 * i;
        return (
          <li key={s.title} className="relative flex min-w-0 flex-1 gap-4 pb-7 last:pb-0 lg:flex-col lg:gap-3 lg:pb-0 lg:pr-6">
            {next && (
              // The line to the next step. It grows downwards on small screens and to the right on big ones.
              <motion.span
                aria-hidden
                initial={{ scale: 0 }}
                whileInView={{ scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.35, delay: delay + 0.15 }}
                className="absolute bottom-0 left-[23px] top-12 w-0.5 origin-top lg:bottom-auto lg:left-12 lg:right-0 lg:top-[23px] lg:h-0.5 lg:w-auto lg:origin-left"
                style={{ background: `linear-gradient(to bottom right, ${s.color}, ${next.color})` }}
              />
            )}
            <motion.span
              initial={{ opacity: 0, scale: 0.5 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ type: "spring", stiffness: 300, damping: 22, delay }}
              className="relative grid size-12 shrink-0 place-items-center rounded-2xl border-2 bg-zinc-900"
              style={{ borderColor: s.color, color: ink(s.color) }}
            >
              <Icon size={20} aria-hidden />
            </motion.span>
            <div>
              <h3 className="text-[16px] font-semibold text-zinc-100">
                {s.title}
                {s.tag && <span className="ml-2 text-[13px] font-normal text-zinc-400">{s.tag}</span>}
              </h3>
              <p className="mt-1 text-[14.5px] leading-relaxed text-zinc-400">{s.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
