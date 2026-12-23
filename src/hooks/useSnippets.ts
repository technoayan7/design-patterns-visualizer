import { useEffect, useState } from "react";
import { loadSnippets } from "../patterns";
import type { PatternDefinition, PatternSnippets } from "../patterns/types";

/** Lazily loads a pattern's code listings: `null` while they are on their way, `"failed"` if they never arrived. */
export function useSnippets(pattern: PatternDefinition): PatternSnippets | "failed" | null {
  const [loaded, setLoaded] = useState<{ id: string; snippets: PatternSnippets | "failed" } | null>(null);
  useEffect(() => {
    let live = true;
    loadSnippets(pattern).then(
      (snippets) => live && setLoaded({ id: pattern.id, snippets }),
      (err: unknown) => {
        console.error(`Failed to load ${pattern.id} snippets`, err);
        if (live) setLoaded({ id: pattern.id, snippets: "failed" });
      },
    );
    return () => {
      live = false;
    };
  }, [pattern]);
  return loaded?.id === pattern.id ? loaded.snippets : null;
}
