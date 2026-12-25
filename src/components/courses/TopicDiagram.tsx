import { useEffect, useMemo, useRef, useState } from "react";
import { ReactFlowProvider, type Rect } from "@xyflow/react";
import { useInView, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { readingMs } from "../../lib/pace";
import { ink } from "../../lib/theme";
import { applyAutoLayout, estimateSize } from "../../patterns/layout";
import type { SimStep } from "../../patterns/types";
import { SmallDiagram } from "../flow/SmallDiagram";
import { StageContext } from "../flow/flowTypes";
import { rich } from "../inspector/rich";
import { Night } from "../night/Night";

/** Room around the boxes, for both sides together. */
const EDGE = 60;
const HEIGHT = { min: 190, max: 460 };
const PHONE_WIDTH = 340;

/** The place of the whole drawing, over all of its steps. */
function areaOf(steps: SimStep[]): Rect {
  const boxes = steps.flatMap((s) => s.nodes.map((n) => ({ x: n.x, y: n.y, ...estimateSize(n) })));
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.w)) - x, height: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

type Drawing = { steps: SimStep[]; area: Rect };

function arrange(draw: () => SimStep[], direction: "TB" | "LR"): Drawing {
  const steps = applyAutoLayout(draw(), direction);
  return { steps, area: areaOf(steps) };
}

/** A phone is narrow. Many boxes side by side would be tiny, so take the direction that keeps them larger. */
function largest(a: Drawing, b: Drawing): Drawing {
  const zoom = ({ area }: Drawing) => Math.min((PHONE_WIDTH - 40) / area.width, (HEIGHT.max - EDGE) / area.height);
  return zoom(b) > zoom(a) ? b : a;
}

const BUTTON = "grid size-9 place-items-center rounded-xl border border-zinc-700 text-zinc-300 transition-colors hover:border-zinc-500 hover:text-zinc-50 disabled:opacity-35 disabled:hover:border-zinc-700";

/** A small diagram inside a topic. It plays once when you reach it, then waits. */
export function TopicDiagram({ draw, name, accent }: { draw: () => SimStep[]; name: string; accent: string }) {
  const phone = useMediaQuery("(max-width: 639px)");
  const { steps, area } = useMemo(() => (phone ? largest(arrange(draw, "TB"), arrange(draw, "LR")) : arrange(draw, "LR")), [draw, phone]);

  const frame = useRef<HTMLElement>(null);
  const near = useInView(frame, { once: true, margin: "400px 0px" });
  const seen = useInView(frame, { amount: 0.5 });
  const [playing, setPlaying] = useState(!useReducedMotion());
  const [{ index, beat }, setAt] = useState({ index: 0, beat: 0 });
  const last = steps.length - 1;
  const running = seen && playing && index < last;
  const step = steps[index];
  const go = (to: number) => setAt((at) => ({ index: Math.min(Math.max(to, 0), last), beat: at.beat + 1 }));

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setAt({ index: index + 1, beat: beat + 1 }), readingMs(step));
    return () => window.clearTimeout(timer);
  }, [running, index, beat, step]);

  /** The page column is at most about 800 pixels wide. */
  const [width, setWidth] = useState(phone ? PHONE_WIDTH : 800);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    // One frame later: the new width changes the height, and that must not happen while sizes are being measured.
    let frameId = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => setWidth(el.clientWidth));
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, []);
  const zoom = Math.min(1.1, (width - 40) / area.width);
  const height = Math.round(Math.min(HEIGHT.max, Math.max(HEIGHT.min, area.height * zoom + EDGE)));

  const atEnd = index === last;
  return (
    <figure ref={frame} aria-label={`Diagram: ${name}`} className="overflow-hidden rounded-2xl border border-zinc-800">
      <Night stars style={{ height }}>
        {near && (
          <StageContext.Provider value={{ accent, speed: 1, anti: false }}>
            <ReactFlowProvider key={String(phone)}>
              <SmallDiagram step={step} beat={beat} accent={accent} glow={accent} label={`${name} diagram`} area={area} />
            </ReactFlowProvider>
          </StageContext.Provider>
        )}
      </Night>
      <figcaption className="flex items-start gap-4 border-t border-zinc-800 bg-zinc-900/60 px-4 py-3.5 max-sm:flex-col max-sm:gap-3 sm:px-5">
        <div className="min-h-[70px] min-w-0 flex-1 max-sm:min-h-[92px]">
          <p className="text-[15px] font-semibold text-zinc-100">
            {last > 0 && (
              <span className="mr-2 tabular-nums" style={{ color: ink(accent) }}>
                {index + 1}/{steps.length}
              </span>
            )}
            {step.title}
          </p>
          <p className="mt-1 text-[14.5px] leading-relaxed text-zinc-300">{rich(step.narrative, accent)}</p>
        </div>
        {last > 0 && (
          <div className="flex shrink-0 gap-1.5">
            <button type="button" className={BUTTON} aria-label="Previous step" disabled={index === 0} onClick={() => (setPlaying(false), go(index - 1))}>
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              className={BUTTON}
              aria-label={atEnd ? "Play again" : playing ? "Pause" : "Play"}
              onClick={() => {
                if (atEnd) go(0);
                setPlaying(atEnd || !playing);
              }}
            >
              {atEnd ? <RotateCcw size={15} /> : playing ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <button type="button" className={BUTTON} aria-label="Next step" disabled={atEnd} onClick={() => (setPlaying(false), go(index + 1))}>
              <ChevronRight size={17} />
            </button>
          </div>
        )}
      </figcaption>
    </figure>
  );
}
