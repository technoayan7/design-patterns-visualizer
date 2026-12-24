import { useSyncExternalStore } from "react";
import { savedStore } from "./storage";

/** Everything a reader can resize. Each screen shape keeps its own sizes, so a phone never gets a laptop's. */
const PARTS = ["side", "bottom", "beside", "notesBelow", "notesBeside"] as const;
export type PanelPart = (typeof PARTS)[number];

/** How the reader likes the panel with the code and the explanation. */
export interface PanelLayout {
  /** Percent of the space around it. A part without a size has its usual one. */
  sizes: Partial<Record<PanelPart, number>>;
  /** Large screens: which side of the diagram the panel is on. */
  onLeft: boolean;
  minimized: boolean;
}

const USUAL: PanelLayout = { sizes: {}, onLeft: false, minimized: false };

const isPercent = (n: unknown): n is number => typeof n === "number" && n > 0 && n < 100;

/** Reads the saved layout and drops anything that isn't valid. */
export function parsePanel(raw: string | null): PanelLayout {
  try {
    const { sizes, onLeft, minimized } = (JSON.parse(raw ?? "") ?? {}) as Record<string, unknown>;
    const saved = (sizes ?? {}) as Record<string, unknown>;
    return {
      sizes: Object.fromEntries(PARTS.filter((part) => isPercent(saved[part])).map((part) => [part, saved[part]])),
      onLeft: onLeft === true,
      minimized: minimized === true,
    };
  } catch {
    return USUAL;
  }
}

/** The size in percent, kept so that the part and its neighbour both have their smallest size in pixels. */
export function clampSize(wantedPx: number, spacePx: number, minPx: number, neighbourPx: number): number {
  const most = Math.max(minPx, spacePx - neighbourPx);
  const px = Math.min(most, Math.max(minPx, wantedPx));
  return Math.min(95, Math.round((px / spacePx) * 1000) / 10);
}

const store = savedStore("dpv-panel", parsePanel);

export const setPanel = (change: Partial<PanelLayout>) => store.set({ ...store.get(), ...change });

/** `null` gives the part its usual size again. */
export function setPanelSize(part: PanelPart, size: number | null) {
  const { [part]: _before, ...others } = store.get().sizes;
  setPanel({ sizes: size === null ? others : { ...others, [part]: size } });
}

export const usePanel = (): PanelLayout => useSyncExternalStore(store.subscribe, store.get);
