import { useSyncExternalStore } from "react";

/** A phone held sideways: wide, but with little height. The same query is in index.css, as `sideways:`. */
export const SIDEWAYS = "(orientation: landscape) and (max-width: 1023px) and (max-height: 500px)";

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", notify);
      return () => mql.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
