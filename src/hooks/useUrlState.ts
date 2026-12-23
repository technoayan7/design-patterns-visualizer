import { useEffect } from "react";
import { isPatternId } from "../patterns/catalog";
import type { PatternConfig, PatternId } from "../patterns/types";
import { SPEEDS, type Speed } from "./usePlayback";
import { LANGS, type Lang } from "../patterns/types";

export interface UrlState {
  pattern: PatternId;
  step: number;
  anti: boolean;
  refactor?: boolean;
  speed: Speed;
  lang: Lang;
  config: PatternConfig | null;
}

function encodeConfig(config: PatternConfig): string {
  const json = JSON.stringify(config);
  return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeConfig(raw: string): PatternConfig | null {
  try {
    const b64 = raw.replace(/-/g, "+").replace(/_/g, "/");
    const parsed: unknown = JSON.parse(decodeURIComponent(escape(atob(b64))));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: PatternConfig = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string" || typeof v === "boolean") out[k] = v;
      else if (Array.isArray(v) && v.every((x) => typeof x === "string")) out[k] = v as string[];
    }
    return out;
  } catch {
    return null;
  }
}

export function readUrlState(): Partial<UrlState> {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.search);
  const out: Partial<UrlState> = {};
  const p = params.get("p");
  if (isPatternId(p)) out.pattern = p;
  const step = Number(params.get("step"));
  if (Number.isInteger(step) && step > 0) out.step = step - 1;
  if (params.get("anti") === "1") out.anti = true;
  if (params.get("mode") === "refactor") out.refactor = true;
  const speed = Number(params.get("speed"));
  if ((SPEEDS as readonly number[]).includes(speed)) out.speed = speed as Speed;
  const lang = params.get("lang");
  if ((LANGS as readonly string[]).includes(lang ?? "")) out.lang = lang as Lang;
  const cfg = params.get("cfg");
  if (cfg) out.config = decodeConfig(cfg);
  return out;
}

export function buildShareUrl(state: UrlState): string {
  const params = new URLSearchParams();
  params.set("p", state.pattern);
  params.set("step", String(state.step + 1));
  if (state.refactor) params.set("mode", "refactor");
  else if (state.anti) params.set("anti", "1");
  if (state.speed !== 1) params.set("speed", String(state.speed));
  if (state.lang !== "java") params.set("lang", state.lang);
  if (state.config) params.set("cfg", encodeConfig(state.config));
  return `${window.location.origin}${window.location.pathname}?${params.toString()}`;
}

/** Keeps the address bar in sync (without history spam) so a refresh restores state. */
export function useSyncUrl(state: UrlState) {
  const url = buildShareUrl(state);
  useEffect(() => {
    window.history.replaceState(null, "", url);
  }, [url]);
}
