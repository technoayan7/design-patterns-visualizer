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
  onTogglePanel: () => void;
  onToggleBigPanel: () => void;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

const CONTROL = "button, a, summary, [role=button]";

/** Space must press the button the keyboard is on. After a mouse click it still means play / pause. */
function isOnControl(target: EventTarget | null, lastClick: EventTarget | null): boolean {
  if (!(target instanceof Element) || !target.matches(CONTROL)) return false;
  return target !== lastClick;
}

/**
 * Inside a panel marked `data-arrow-scroll`, ↑ and ↓ scroll the text instead of switching lesson.
 * Clicking plain text focuses nothing, so then the last click says where the user is.
 */
function isReading(target: EventTarget | null, lastClick: EventTarget | null): boolean {
  const place = target === document.body ? lastClick : target;
  return place instanceof Element && place.closest("[data-arrow-scroll]") !== null;
}

export function useKeyboardShortcuts(handlers: ShortcutHandlers) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });

  useEffect(() => {
    let lastClick: EventTarget | null = null;
    const onPointer = (event: PointerEvent) => {
      // Keep the button rather than its icon, which may be swapped by the click.
      lastClick = (event.target instanceof Element && event.target.closest(CONTROL)) || event.target;
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Tab") lastClick = null; // from here on, the focus says where the user is
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      if (event.key === " " && isOnControl(event.target, lastClick)) return;
      if ((event.key === "ArrowUp" || event.key === "ArrowDown") && isReading(event.target, lastClick)) return;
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
        c: h.onTogglePanel,
        e: h.onToggleBigPanel,
      };
      const action = map[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
}
