import { useEffect, useSyncExternalStore } from "react";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { read, save } from "./storage";

export type DarkTheme = "charcoal" | "graphite" | "midnight" | "nebula" | "black";
export type Theme = "light" | DarkTheme;

/** In the order the picker shows them. Colours live in index.css, one block per theme. */
export const THEMES: ReadonlyArray<{ id: Theme; name: string; hint: string }> = [
  { id: "light", name: "Light", hint: "White boxes on soft grey." },
  { id: "charcoal", name: "Charcoal", hint: "Neutral grey, like a code editor." },
  { id: "graphite", name: "Graphite", hint: "Lighter and cooler, like brushed metal." },
  { id: "midnight", name: "Midnight", hint: "Deep blue." },
  { id: "nebula", name: "Nebula", hint: "Deep violet." },
  { id: "black", name: "Black", hint: "Pure black, best on OLED screens." },
];
const DEFAULT_DARK: DarkTheme = "charcoal";

/** index.html reads both keys too, so the first paint already has the right colours. */
const MODE_KEY = "dpv-theme";
const DARK_KEY = "dpv-dark-theme";

/** Values that end up in SVG attributes / React Flow markers, where CSS variables don't resolve. */
export const PALETTE: Record<Theme, { idleEdge: string; dots: string; canvas: string }> = {
  light: { idleEdge: "#a1a1aa", dots: "#d4d4d8", canvas: "#f4f4f5" },
  charcoal: { idleEdge: "#707070", dots: "#3a3a3a", canvas: "#1a1a1a" },
  graphite: { idleEdge: "#7b7b87", dots: "#474750", canvas: "#25252a" },
  midnight: { idleEdge: "#5f6f8c", dots: "#2b3950", canvas: "#0e1522" },
  nebula: { idleEdge: "#6f6296", dots: "#372d56", canvas: "#151126" },
  black: { idleEdge: "#4a4a52", dots: "#27272a", canvas: "#050506" },
};

export const modeOf = (theme: Theme): "light" | "dark" => (theme === "light" ? "light" : "dark");

const isDarkTheme = (id: string | null): id is DarkTheme => id !== null && id !== "light" && id in PALETTE;

function readDarkTheme(): DarkTheme {
  const stored = read(DARK_KEY);
  return isDarkTheme(stored) ? stored : DEFAULT_DARK;
}

function readMode(): "light" | "dark" | null {
  const stored = read(MODE_KEY);
  return stored === "dark" || stored === "light" ? stored : null;
}

/** What was picked. Shared, so every part of the page changes together. */
let picked: { mode: "light" | "dark" | null; darkTheme: DarkTheme } | null = null;
const listeners = new Set<() => void>();
const getPicked = () => (picked ??= { mode: readMode(), darkTheme: readDarkTheme() });
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function pick(next: Theme) {
  const mode = modeOf(next);
  picked = { mode, darkTheme: next === "light" ? getPicked().darkTheme : next };
  save(MODE_KEY, mode);
  if (next !== "light") save(DARK_KEY, next);
  listeners.forEach((l) => l());
}

/** The theme: light or dark follows the OS until the user picks one, and <html> carries the result for the CSS. */
export function useTheme() {
  const { mode, darkTheme } = useSyncExternalStore(subscribe, getPicked);
  const osLight = useMediaQuery("(prefers-color-scheme: light)");
  const theme: Theme = (mode ?? (osLight ? "light" : "dark")) === "light" ? "light" : darkTheme;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("light", theme === "light");
    root.classList.toggle("dark", theme !== "light");
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PALETTE[theme].canvas);
  }, [theme]);

  /** Light, or the dark theme used last. */
  const toggle = () => pick(theme === "light" ? darkTheme : "light");
  return { theme, pick, toggle };
}
