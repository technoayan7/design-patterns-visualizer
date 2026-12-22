import { useCallback, useEffect, useState } from "react";
import { readingMs } from "../lib/pace";
import type { SimStep } from "../patterns/types";

export const SPEEDS = [0.5, 1, 2] as const;
export type Speed = (typeof SPEEDS)[number];

export interface Playback {
  index: number;
  playing: boolean;
  speed: Speed;
  atEnd: boolean;
  /** How long auto-play stays on the current step at this speed. */
  stepMs: number;
  setSpeed: (speed: Speed) => void;
  toggle: () => void;
  pause: () => void;
  next: () => void;
  prev: () => void;
  reset: () => void;
  seek: (index: number) => void;
}

export function usePlayback(steps: SimStep[], initial: { index?: number; speed?: Speed } = {}): Playback {
  const [rawIndex, setRawIndex] = useState(initial.index ?? 0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(initial.speed ?? 1);

  const last = Math.max(0, steps.length - 1);
  const index = Math.min(Math.max(rawIndex, 0), last);
  const atEnd = index >= last;
  // Playback stops by itself at the last step; derived rather than synced via an effect.
  const running = playing && !atEnd;
  const stepMs = steps[index] ? readingMs(steps[index]) / speed : 0;

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setRawIndex(index + 1), stepMs);
    return () => window.clearTimeout(timer);
  }, [running, index, stepMs]);

  const seek = useCallback((i: number) => setRawIndex(Math.min(Math.max(i, 0), last)), [last]);
  const next = useCallback(() => setRawIndex((i) => Math.min(Math.min(i, last) + 1, last)), [last]);
  const prev = useCallback(() => setRawIndex((i) => Math.max(Math.min(i, last) - 1, 0)), [last]);
  const pause = useCallback(() => setPlaying(false), []);
  const reset = useCallback(() => {
    setPlaying(false);
    setRawIndex(0);
  }, []);
  const toggle = useCallback(() => {
    if (!running && atEnd) setRawIndex(0);
    setPlaying(!running);
  }, [running, atEnd]);

  return { index, playing: running, speed, atEnd, stepMs, setSpeed, toggle, pause, next, prev, reset, seek };
}
