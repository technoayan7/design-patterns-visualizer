import { useEffect, useRef } from "react";

export interface ShortcutHandlers {
  onPrevPattern: () => void;
  onNextPattern: () => void;
  onTogglePlay: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  onReset: () => void;
  onToggleAnti: () => void;
  onToggleTheme: () => void;
  onToggleSplit: () => void;
  onToggleQuiz: () => void;
  onToggleRefactor: () => void;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export function useKeyboardShortcuts(handlers: ShortcutHandlers) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      const h = ref.current;
      const map: Record<string, (() => void) | undefined> = {
        ArrowUp: h.onPrevPattern,
        ArrowDown: h.onNextPattern,
        ArrowLeft: h.onStepBack,
        ArrowRight: h.onStepForward,
        " ": h.onTogglePlay,
        r: h.onReset,
        a: h.onToggleAnti,
        t: h.onToggleTheme,
        s: h.onToggleSplit,
        q: h.onToggleQuiz,
        f: h.onToggleRefactor,
      };
      const action = map[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
