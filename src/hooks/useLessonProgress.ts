import { useEffect, useRef } from "react";
import { setDone, setLast } from "../lib/progress";
import type { PatternId } from "../patterns/types";

/** Remembers how far the reader got in a lesson. Only steps they take count, not the one a shared link opens. */
export function useLessonProgress(id: PatternId, index: number, total: number) {
  const seen = useRef({ id, index });
  useEffect(() => {
    const moved = seen.current.id === id && seen.current.index !== index;
    seen.current = { id, index };
    if (!moved || index === 0) return;
    setLast({ id, step: index + 1, total });
    if (index === total - 1) setDone(id, true);
  }, [id, index, total]);
}
