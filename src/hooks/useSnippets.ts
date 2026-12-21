import { useEffect, useState } from "react";
import { loadSnippets } from "../patterns";
import type { PatternDefinition, PatternSnippets } from "../patterns/types";

/** Lazily loads a pattern's code listings; `null` while the chunk is in flight. */
export function useSnippets(pattern: PatternDefinition): PatternSnippets | null {
  const [loaded, setLoaded] = useState<{ id: string; snippets: PatternSnippets } | null>(null);
  useEffect(() => {
    let live = true;
    loadSnippets(pattern).then(
      (snippets) => live && setLoaded({ id: pattern.id, snippets }),
      (err: unknown) => console.error(`Failed to load ${pattern.id} snippets`, err),
    );
    return () => {
      live = false;
    };
  }, [pattern]);
  return loaded?.id === pattern.id ? loaded.snippets : null;
}
