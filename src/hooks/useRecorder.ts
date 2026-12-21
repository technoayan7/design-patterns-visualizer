import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderState = "idle" | "recording" | "unsupported";

function pickMime(): string {
  const candidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}

/**
 * Records the current tab via the browser's screen-share prompt and downloads
 * a .webm when stopped. No server, no extra dependencies.
 */
export function useRecorder(fileName: () => string) {
  const supported = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia && typeof MediaRecorder !== "undefined";
  const [state, setState] = useState<RecorderState>(supported ? "idle" : "unsupported");
  const recorder = useRef<MediaRecorder | null>(null);
  const nameRef = useRef(fileName);
  useEffect(() => {
    nameRef.current = fileName;
  });

  const stop = useCallback(() => {
    const r = recorder.current;
    if (r && r.state !== "inactive") r.stop();
  }, []);

  /** Resolves true once recording has actually started (user accepted the prompt). */
  const start = useCallback(async (): Promise<boolean> => {
    if (!supported || recorder.current) return false;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 60 },
        audio: false,
        // Chromium hints: offer this tab first and keep the user on it.
        preferCurrentTab: true,
        selfBrowserSurface: "include",
      } as DisplayMediaStreamOptions);
    } catch {
      return false;
    }
    const mimeType = pickMime();
    const r = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 8_000_000 } : undefined);
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      recorder.current = null;
      setState("idle");
      const blob = new Blob(chunks, { type: r.mimeType || "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${nameRef.current()}.${r.mimeType.includes("mp4") ? "mp4" : "webm"}`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    };
    // The user can end sharing from the browser's own bar.
    stream.getVideoTracks()[0]?.addEventListener("ended", () => r.state !== "inactive" && r.stop());
    recorder.current = r;
    r.start(250);
    setState("recording");
    return true;
  }, [supported]);

  return { state, start, stop };
}
