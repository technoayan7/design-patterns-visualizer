import type { Category, Level, Tone, Track } from "../patterns/types";

export const CATEGORY_META: Record<Category, { label: string; color: string; track: Track }> = {
  principles: { label: "Principles", color: "#ec4899", track: "lld" },
  creational: { label: "Creational", color: "#10b981", track: "lld" },
  structural: { label: "Structural", color: "#8b5cf6", track: "lld" },
  behavioral: { label: "Behavioral", color: "#0ea5e9", track: "lld" },
  distributed: { label: "Distributed", color: "#f97316", track: "lld" },
  concurrency: { label: "Threads & concurrency", color: "#2dd4bf", track: "lld" },
  objectDesign: { label: "Object design", color: "#6366f1", track: "lld" },
  internet: { label: "How the internet works", color: "#38bdf8", track: "hld" },
  scaling: { label: "Scaling", color: "#14b8a6", track: "hld" },
  traffic: { label: "Traffic control", color: "#3b82f6", track: "hld" },
  caching: { label: "Caching", color: "#eab308", track: "hld" },
  databases: { label: "Databases", color: "#84cc16", track: "hld" },
  messaging: { label: "Messaging", color: "#d946ef", track: "hld" },
  architecture: { label: "Architecture", color: "#f472b6", track: "hld" },
  security: { label: "Security", color: "#a78bfa", track: "hld" },
  reliability: { label: "Reliability", color: "#fb923c", track: "hld" },
  caseStudies: { label: "Case studies", color: "#22d3ee", track: "hld" },
  languageModels: { label: "How AI models work", color: "#c084fc", track: "ai" },
  aiApps: { label: "Building with AI", color: "#f0abfc", track: "ai" },
  containers: { label: "Containers", color: "#2496ed", track: "infra" },
  orchestration: { label: "Kubernetes", color: "#6d8ff0", track: "infra" },
  cloud: { label: "Cloud", color: "#fbbf24", track: "infra" },
  delivery: { label: "Releasing software", color: "#34d399", track: "infra" },
  observability: { label: "Prometheus & Grafana", color: "#fdba74", track: "infra" },
};

export const TRACK_META: Record<
  Track,
  { label: string; short: string; insight: string; antiInsight: string; compare: string; compareHint: string; state: string }
> = {
  lld: {
    label: "Low-level design",
    short: "LLD",
    insight: "Why it helps",
    antiInsight: "Why it hurts",
    compare: "See it without the pattern",
    compareHint: "the messy version",
    state: "What's in memory",
  },
  ai: {
    label: "AI systems",
    short: "AI",
    insight: "Why it matters",
    antiInsight: "What goes wrong",
    compare: "See it without this",
    compareHint: "the simple setup",
    state: "The system right now",
  },
  infra: {
    label: "Infrastructure",
    short: "Infra",
    insight: "Why it matters",
    antiInsight: "What goes wrong",
    compare: "See it without this",
    compareHint: "doing it by hand",
    state: "The system right now",
  },
  hld: {
    label: "System design",
    short: "HLD",
    insight: "Why it matters",
    antiInsight: "What goes wrong",
    compare: "See it without this",
    compareHint: "the simple setup",
    state: "The system right now",
  },
};

export const LEVEL_META: Record<Level, { label: string; hint: string; color: string }> = {
  beginner: { label: "Beginner", hint: "what it is and why", color: "#10b981" },
  experienced: { label: "Experienced", hint: "using it in real code", color: "#0ea5e9" },
  senior: { label: "Senior / Staff", hint: "scale, failures and judgement", color: "#a855f7" },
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

/**
 * A colour for text. Accents are picked to glow, so each theme limits how dark or bright they
 * may be as text (`--ink-min`, `--ink-max` in index.css). Keep the plain colour for borders, glows and bars.
 */
export function ink(color: string): string {
  return `oklch(from ${color} clamp(var(--ink-min), l, var(--ink-max)) c h)`;
}

export const SPRING = { type: "spring", stiffness: 350, damping: 30 } as const;
export const SOFT_SPRING = { type: "spring", stiffness: 220, damping: 26 } as const;

/** Shortest time a step is shown at 1x; `readingMs` adds time for its text. */
export const STEP_BASE_MS = 1900;
export const PACKET_BASE_MS = 950;
