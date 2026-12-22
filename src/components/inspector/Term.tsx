import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GlossaryEntry } from "../../lib/glossary";
import { withAlpha } from "../../lib/theme";

const WIDTH = 300;
const MARGIN = 12;
/** Room the note needs below the word; with less than this it opens above. */
const ROOM = 150;

/** A hard word inside a text. Tap it, click it or move the keyboard focus to it to see what it means. */
export function Term({ entry, text, accent }: { entry: GlossaryEntry; text: string; accent: string }) {
  const noteId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const openBeforePress = useRef(false);
  /** Where the word is on screen while its note is open. */
  const [spot, setSpot] = useState<DOMRect | null>(null);
  const open = spot !== null;
  const show = () => setSpot(button.current?.getBoundingClientRect() ?? null);
  const hide = () => setSpot(null);

  useEffect(() => {
    const word = button.current;
    if (!open || !word) return;
    const follow = () => setSpot(word.getBoundingClientRect());
    const onPress = (event: PointerEvent) => {
      if (!(event.target instanceof Node && word.contains(event.target))) setSpot(null);
    };
    // Close the note once its word is scrolled out of the panel.
    const observer = new IntersectionObserver(([seen]) => {
      if (!seen.isIntersecting) setSpot(null);
    });
    observer.observe(word);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    window.addEventListener("pointerdown", onPress);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
      window.removeEventListener("pointerdown", onPress);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-describedby={open ? noteId : undefined}
        onPointerDown={() => (openBeforePress.current = open)}
        onFocus={show}
        onBlur={hide}
        // A press already opened the note through focus, so compare with how it was before the press.
        onClick={(event) => (event.detail > 0 && openBeforePress.current ? hide() : show())}
        onKeyDown={(event) => {
          if (event.key === "Escape") hide();
          if (event.key === " ") event.stopPropagation(); // Space would start the animation
        }}
        className="-my-1 cursor-help py-1 text-left font-[inherit] underline decoration-dashed underline-offset-[3px]"
        style={{ textDecorationColor: accent }}
      >
        {text}
      </button>
      {spot && createPortal(<Note id={noteId} entry={entry} spot={spot} accent={accent} />, document.body)}
    </>
  );
}

/** Drawn at the end of the page, so the scrolling panel can't cut it off. */
function Note({ id, entry, spot, accent }: { id: string; entry: GlossaryEntry; spot: DOMRect; accent: string }) {
  const width = Math.min(WIDTH, window.innerWidth - 2 * MARGIN);
  const left = Math.max(MARGIN, Math.min(spot.left, window.innerWidth - width - MARGIN));
  const below = window.innerHeight - spot.bottom >= ROOM;
  return (
    <div
      id={id}
      role="tooltip"
      className="fixed z-50 rounded-xl border bg-zinc-900 px-3 py-2.5 shadow-(--shadow-glass)"
      style={{
        left,
        width,
        ...(below ? { top: spot.bottom + 4 } : { bottom: window.innerHeight - spot.top + 4 }),
        borderColor: withAlpha(accent, 0.5),
      }}
    >
      <p className="text-[13px] font-semibold text-zinc-50">{entry.term}</p>
      <p className="mt-0.5 text-[13.5px] leading-relaxed text-zinc-300">{entry.meaning}</p>
    </div>
  );
}
