import { useCallback, useEffect, useRef } from "react";
import type { Tone } from "../patterns/types";

const FREQ: Record<Tone, number> = {
  accent: 660,
  neutral: 520,
  success: 880,
  warning: 440,
  danger: 196,
};

/**
 * Synthesised, sample-free UI feedback: a short sine "pulse" layered with a
 * filtered noise click. Muted by default; the AudioContext is only created
 * from a user gesture (the toggle), satisfying autoplay policies.
 */
export function useAudioPulse(enabled: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const ensure = useCallback((): AudioContext | null => {
    if (typeof window === "undefined" || !("AudioContext" in window)) return null;
    if (!ctxRef.current) ctxRef.current = new AudioContext();
    if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
    return ctxRef.current;
  }, []);

  const play = useCallback(
    (tone: Tone, force = false) => {
      if (!enabledRef.current && !force) return;
      const ctx = ensure();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(FREQ[tone], now);
      osc.frequency.exponentialRampToValueAtTime(FREQ[tone] * (tone === "danger" ? 0.7 : 1.25), now + 0.12);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.07, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);

      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.02), ctx.sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length);
      const noise = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const clickGain = ctx.createGain();
      noise.buffer = buffer;
      filter.type = "highpass";
      filter.frequency.value = 2400;
      clickGain.gain.value = 0.035;
      noise.connect(filter).connect(clickGain).connect(ctx.destination);
      noise.start(now);
    },
    [ensure],
  );

  useEffect(() => () => void ctxRef.current?.close(), []);

  return { play, ensure };
}
