import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { PACKET_BASE_MS } from "../../lib/theme";
import { useStage, type Arrival } from "./flowTypes";

/** Milliseconds until the light of this step reaches a box. */
export function useWake(arrival: Arrival | undefined): number {
  const { speed } = useStage();
  const still = useReducedMotion();
  return arrival && !still ? (arrival.after * PACKET_BASE_MS) / speed : 0;
}

/** Cause before effect: a box keeps the values of the step before until the light that changes them arrives. */
export function useArrived<T>(next: T, wake: number): T {
  const [state, setState] = useState({ shown: next, next });
  // A new step: whatever the last one brought is here by now, even if you moved on early.
  if (state.next !== next) setState({ shown: state.next, next });
  useEffect(() => {
    const timer = window.setTimeout(() => setState({ shown: next, next }), wake);
    return () => window.clearTimeout(timer);
  }, [next, wake]);
  return wake === 0 ? next : state.shown;
}
