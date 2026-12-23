import type { CSSProperties } from "react";

/** Two strokes for the tail, then the light itself: a wide soft one, a narrower one, and a white core. */
const STROKES = [
  { tail: 1, width: 2.5, opacity: 0.45 },
  { tail: 0.5, width: 5, opacity: 0.6 },
  { tail: 0, width: 28, opacity: 0.13 },
  { tail: 0, width: 15, opacity: 0.38 },
  { tail: 0, width: 6.5, opacity: 1, white: true },
] as const;

interface Props {
  d: string;
  color: string;
  seconds: number;
  delay?: number;
  /** Runs once, instead of again and again. */
  once?: boolean;
  /** Runs from the end to the start. */
  back?: boolean;
  /** Length of the tail, as a part of the whole path. */
  tail?: number;
  size?: number;
}

/** A light with a tail that runs along an SVG path. It's only dashes that move, so no script has to run. */
export function Comet({ d, color, seconds, delay = 0, once, back, tail = 0.16, size = 1 }: Props) {
  return (
    <g aria-hidden className="comet" style={{ "--seconds": `${seconds}s`, "--delay": `${delay}s`, "--times": once ? 1 : "infinite" } as CSSProperties}>
      {STROKES.map((s) => {
        const long = tail * s.tail;
        return (
          <path
            key={s.width}
            d={d}
            fill="none"
            pathLength={1}
            stroke={"white" in s ? "#fffaf0" : color}
            strokeWidth={s.width * size}
            strokeOpacity={s.opacity}
            strokeLinecap={s.tail ? "butt" : "round"}
            strokeDasharray={`${long} 3`}
            style={{ "--from": back ? -1 : long, "--to": back ? 0 : long - 1 } as CSSProperties}
          />
        );
      })}
    </g>
  );
}
