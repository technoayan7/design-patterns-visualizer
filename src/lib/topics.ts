import { useMemo, useSyncExternalStore } from "react";
import { savedStore } from "./storage";

/** Finished course topics, as "go/slices". */
export function parseTopics(raw: string | null): string[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

const store = savedStore("dpv-topics", parseTopics);

export const topicKey = (course: string, topic: string) => `${course}/${topic}`;

export function setTopicDone(key: string, isDone: boolean) {
  const others = store.get().filter((k) => k !== key);
  store.set(isDone ? [...others, key] : others);
}

export function useTopicsDone(): ReadonlySet<string> {
  const list = useSyncExternalStore(store.subscribe, store.get);
  return useMemo(() => new Set(list), [list]);
}
