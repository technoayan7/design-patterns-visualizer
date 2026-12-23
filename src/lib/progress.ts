import { useMemo, useSyncExternalStore } from "react";
import { isPatternId, type PatternId } from "../patterns/catalog";
import { isPathId, type PathId } from "./paths";
import { read, save } from "./storage";

export interface Progress {
  /** Finished lessons: played to the last step, or ticked by hand. */
  done: PatternId[];
  /** Where the reader was last. `step` counts from 1. */
  last: { id: PatternId; step: number; total: number } | null;
  /** The learning path they follow. */
  path: PathId | null;
}

const KEY = "dpv-progress";
const EMPTY: Progress = { done: [], last: null, path: null };

/** Reads saved progress and drops anything that isn't valid, such as a lesson that no longer exists. */
export function parseProgress(raw: string | null): Progress {
  try {
    const { done, last, path } = (JSON.parse(raw ?? "") ?? {}) as Partial<Record<keyof Progress, unknown>>;
    const { id, step, total } = (last ?? {}) as Record<string, unknown>;
    return {
      done: Array.isArray(done) ? [...new Set(done.filter((x): x is PatternId => typeof x === "string" && isPatternId(x)))] : [],
      last: typeof id === "string" && isPatternId(id) && Number.isInteger(step) && Number.isInteger(total) ? { id, step: step as number, total: total as number } : null,
      path: isPathId(path) ? path : null,
    };
  } catch {
    return EMPTY;
  }
}

let current: Progress | null = null;
const listeners = new Set<() => void>();
const getProgress = (): Progress => (current ??= parseProgress(read(KEY)));

function reload() {
  current = null;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    window.addEventListener("storage", reload); // changed in another tab
    window.addEventListener("pageshow", reload); // the Back button can bring back an old copy of the page
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener("storage", reload);
    window.removeEventListener("pageshow", reload);
  };
}

function update(change: Partial<Progress>) {
  current = { ...getProgress(), ...change };
  save(KEY, JSON.stringify(current));
  listeners.forEach((l) => l());
}

export function setDone(id: PatternId, isDone: boolean) {
  const { done } = getProgress();
  if (done.includes(id) !== isDone) update({ done: isDone ? [...done, id] : done.filter((x) => x !== id) });
}

export const setLast = (last: Progress["last"]) => update({ last });
export const setPath = (path: PathId) => update({ path });
/** Forgets finished lessons, but keeps the chosen path. */
export const clearProgress = () => update({ done: [], last: null });

export function useProgress(): Omit<Progress, "done"> & { done: ReadonlySet<PatternId> } {
  const progress = useSyncExternalStore(subscribe, getProgress);
  const done = useMemo(() => new Set(progress.done), [progress.done]);
  return { ...progress, done };
}
