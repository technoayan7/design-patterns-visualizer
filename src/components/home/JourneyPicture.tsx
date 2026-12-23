import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

/** Moves for a moment when it comes into view, so it never moves for long without being asked. */
const HELLO_MS = 5000;

/** The whole food order journey, drawn by the page it links to. */
export function JourneyPicture() {
  const ref = useRef<HTMLCanvasElement>(null);
  const calm = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current!;
    const card = canvas.closest("a")!;
    let raf = 0;
    let seconds = 0;
    let last = 0;
    let until = 0;
    let pointed = false;
    let draw: ((canvas: HTMLCanvasElement, seconds: number) => void) | null = null;

    const frame = (now: number) => {
      raf = 0;
      if (last) seconds += Math.min(0.05, (now - last) / 1000);
      last = now;
      draw?.(canvas, seconds);
      if (!calm && (pointed || now < until)) raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (raf) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const over = () => {
      pointed = true;
      wake();
    };
    const out = () => {
      pointed = false;
    };
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        void Promise.all([import("../journey/stage"), document.fonts?.ready]).then(([stage]) => {
          if (raf < 0) return;
          draw = stage.drawPostcard;
          until = performance.now() + HELLO_MS;
          wake();
        });
      },
      { threshold: 0.2 },
    );
    seen.observe(canvas);
    const sized = new ResizeObserver(wake);
    sized.observe(canvas);
    card.addEventListener("pointerenter", over);
    card.addEventListener("pointerleave", out);
    return () => {
      cancelAnimationFrame(raf);
      raf = -1;
      seen.disconnect();
      sized.disconnect();
      card.removeEventListener("pointerenter", over);
      card.removeEventListener("pointerleave", out);
    };
  }, [calm]);

  return <canvas ref={ref} className="size-full bg-[#070b16]" />;
}
