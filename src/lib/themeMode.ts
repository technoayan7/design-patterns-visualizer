import { useEffect, useState } from "react";

export type ThemeMode = "dark" | "light";

const STORAGE_KEY = "dpv-theme";

/** Values that end up in SVG attributes / React Flow markers, where CSS variables don't resolve. */
export const PALETTE: Record<ThemeMode, { idleEdge: string; dots: string; canvas: string }> = {
  dark: { idleEdge: "#3f3f46", dots: "#27272a", canvas: "#09090b" },
  light: { idleEdge: "#a1a1aa", dots: "#d4d4d8", canvas: "#f4f4f5" },
};

export function readInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/** Owns the theme: persists it and mirrors it onto <html> so the CSS palette swaps. */
export function useThemeMode() {
  const [mode, setMode] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("light", mode === "light");
    root.classList.toggle("dark", mode === "dark");
    root.style.colorScheme = mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PALETTE[mode].canvas);
    window.localStorage.setItem(STORAGE_KEY, mode);
  }, [mode]);

  return [mode, setMode] as const;
}
