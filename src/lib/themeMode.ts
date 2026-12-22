import { useEffect, useState } from "react";
import { useMediaQuery } from "../hooks/useMediaQuery";

export type ThemeMode = "dark" | "light";

const STORAGE_KEY = "dpv-theme";

/** Values that end up in SVG attributes / React Flow markers, where CSS variables don't resolve. */
export const PALETTE: Record<ThemeMode, { idleEdge: string; dots: string; canvas: string }> = {
  dark: { idleEdge: "#3f3f46", dots: "#27272a", canvas: "#09090b" },
  light: { idleEdge: "#a1a1aa", dots: "#d4d4d8", canvas: "#f4f4f5" },
};

/** The theme picked on an earlier visit, if any. Storage can be blocked; the site must still open. */
function readChoice(): ThemeMode | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "dark" || stored === "light" ? stored : null;
  } catch {
    return null;
  }
}

function saveChoice(mode: ThemeMode) {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* storage is blocked: the choice lasts until the page closes */
  }
}

/** Owns the theme: follows the OS until the user picks one, and mirrors it onto <html> so the CSS palette swaps. */
export function useThemeMode() {
  const [choice, setChoice] = useState(readChoice);
  const osLight = useMediaQuery("(prefers-color-scheme: light)");
  const mode: ThemeMode = choice ?? (osLight ? "light" : "dark");

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("light", mode === "light");
    root.classList.toggle("dark", mode === "dark");
    root.style.colorScheme = mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PALETTE[mode].canvas);
  }, [mode]);

  const pick = (next: ThemeMode) => {
    setChoice(next);
    saveChoice(next);
  };
  return [mode, pick] as const;
}
