import { useMemo, useSyncExternalStore } from "react";
import { isPatternId, type PatternId } from "../patterns/catalog";
import { today } from "./day";
import { learn, type Memory } from "./memory";
import { isPathId, type PathId } from "./paths";
import { savedStore } from "./storage";

export interface Progress {
  /** Finished lessons: played to the last step, or ticked by hand. */
  memory: Partial<Record<PatternId, Memory>>;
  /** Where the reader was last. `step` counts from 1. */
  last: { id: PatternId; step: number; total: number } | null;
  /** The learning path they follow. */
  path: PathId | null;
}

const EMPTY: Progress = { memory: {}, last: null, path: null };

const isMemory = (m: unknown): m is Memory => {
  const { day, times } = (m ?? {}) as Partial<Memory>;
  return Number.isInteger(day) && Number.isInteger(times) && times! > 0;
};

/** Reads saved progress and drops anything that isn't valid, such as a lesson that no longer exists. */
export function parseProgress(raw: string | null, day = today()): Progress {
  try {
    // `done` is how finished lessons were saved before we kept their dates. Those count as learned today.
    const { done, memory, last, path } = (JSON.parse(raw ?? "") ?? {}) as Record<string, unknown>;
    const { id, step, total } = (last ?? {}) as Record<string, unknown>;
    const saved = memory ? Object.entries(memory) : Array.isArray(done) ? done.map((x) => [x, learn(undefined, day)]) : [];
    return {
      memory: Object.fromEntries(saved.filter(([x, m]) => typeof x === "string" && isPatternId(x) && isMemory(m))),
      last: typeof id === "string" && isPatternId(id) && Number.isInteger(step) && Number.isInteger(total) ? { id, step: step as number, total: total as number } : null,
      path: isPathId(path) ? path : null,
    };
  } catch {
    return EMPTY;
  }
}

const store = savedStore("dpv-progress", parseProgress);
const update = (change: Partial<Progress>) => store.set({ ...store.get(), ...change });

/** Finishing a lesson again counts as a review. */
export function setDone(id: PatternId, isDone: boolean) {
  const { [id]: before, ...others } = store.get().memory;
  if (isDone) update({ memory: { ...others, [id]: learn(before, today()) } });
  else if (before) update({ memory: others });
}
/** Refreshes a lesson that is already finished. */
export const reviewLesson = (id: PatternId) => store.get().memory[id] && setDone(id, true);

export const setLast = (last: Progress["last"]) => update({ last });
export const setPath = (path: PathId) => update({ path });
/** Forgets finished lessons, but keeps the chosen path. */
export const clearProgress = () => update({ memory: {}, last: null });

export function useProgress(): Progress & { done: ReadonlySet<PatternId> } {
  const progress = useSyncExternalStore(store.subscribe, store.get);
  const done = useMemo(() => new Set(Object.keys(progress.memory) as PatternId[]), [progress.memory]);
  return { ...progress, done };
}
