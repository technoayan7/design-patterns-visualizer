import type { Category, Tone } from "../patterns/types";

export const CATEGORY_META: Record<Category, { label: string; color: string }> = {
  creational: { label: "Creational", color: "#10b981" },
  structural: { label: "Structural", color: "#8b5cf6" },
  behavioral: { label: "Behavioral", color: "#0ea5e9" },
  distributed: { label: "Distributed", color: "#f97316" },
};

export const ANTI_COLOR = "#f43f5e";

export const TONE_COLOR: Record<Exclude<Tone, "accent">, string> = {
  neutral: "#a1a1aa",
  success: "#22c55e",
  danger: "#ef4444",
  warning: "#f59e0b",
};

export function toneColor(tone: Tone | undefined, accent: string): string {
  if (!tone || tone === "accent") return accent;
  return TONE_COLOR[tone];
}

export function withAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const SPRING = { type: "spring", stiffness: 350, damping: 30 } as const;
export const SOFT_SPRING = { type: "spring", stiffness: 220, damping: 26 } as const;

export const STEP_BASE_MS = 1900;
export const PACKET_BASE_MS = 950;
