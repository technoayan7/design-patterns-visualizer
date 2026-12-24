/* A separator that can be moved is a control, which an <hr> is not. */
/* oxlint-disable jsx-a11y/no-noninteractive-tabindex, jsx-a11y/prefer-tag-over-role */
import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { clampSize } from "../../lib/panel";

interface Props {
  label: string;
  /** What is resized. Its size is a percentage of its parent's. */
  target: RefObject<HTMLElement | null>;
  /** The edge of `target` that the handle sits on. */
  edge: "left" | "right" | "top";
  /** The smallest `target`, and the smallest neighbour, in pixels. */
  min: number;
  neighbour: number;
  /** `done` is false while the reader is still dragging. */
  onResize: (percent: number, done: boolean) => void;
  /** Double-click: back to the usual size. */
  onReset: () => void;
}

/** One press of an arrow key, in pixels. */
const KEY_STEP = 32;

const PLACE = {
  left: "inset-y-0 -left-1.5 w-3 cursor-col-resize",
  right: "inset-y-0 -right-1.5 w-3 cursor-col-resize",
  top: "inset-x-0 -top-2 h-4 cursor-row-resize max-lg:-top-2.5 max-lg:h-5",
};

/** The edge between two areas. Drag it, or focus it and use the arrow keys. */
export function ResizeHandle({ label, target, edge, min, neighbour, onResize, onReset }: Props) {
  const handle = useRef<HTMLDivElement>(null);
  const drag = useRef<{ from: number; size: number; percent: number | null } | null>(null);
  const upright = edge !== "top"; // the line stands up, so the size is a width
  const grows = edge === "right" ? 1 : -1;

  const measure = () => {
    const el = target.current;
    const space = el?.parentElement;
    if (!el || !space) return { size: 0, space: 1 };
    return upright ? { size: el.offsetWidth, space: space.clientWidth } : { size: el.offsetHeight, space: space.clientHeight };
  };
  const percentFor = (px: number) => clampSize(px, measure().space, min, neighbour);

  // Screen readers hear the real size, which can come from the usual layout.
  useLayoutEffect(() => {
    const { size, space } = measure();
    handle.current?.setAttribute("aria-valuenow", String(Math.round((size / space) * 100)));
  });

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault(); // no text selection
    e.currentTarget.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { from: upright ? e.clientX : e.clientY, size: measure().size, percent: null };
  };
  const onPointerMove = (e: PointerEvent) => {
    const now = drag.current;
    if (!now) return;
    const moved = (upright ? e.clientX : e.clientY) - now.from;
    if (moved === 0 && now.percent === null) return;
    now.percent = percentFor(now.size + moved * grows);
    onResize(now.percent, false);
  };
  const stop = () => {
    const percent = drag.current?.percent ?? null;
    drag.current = null;
    if (percent !== null) onResize(percent, true);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const way = { ArrowLeft: upright ? -1 : 0, ArrowRight: upright ? 1 : 0, ArrowUp: upright ? 0 : -1, ArrowDown: upright ? 0 : 1 }[e.key];
    if (!way) return;
    e.preventDefault();
    e.stopPropagation(); // the arrows also change step and lesson
    onResize(percentFor(measure().size + way * grows * KEY_STEP), true);
  };

  return (
    <div
      ref={handle}
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={upright ? "vertical" : "horizontal"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={50}
      title="Drag to resize. Double-click for the usual size."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
      className={`resize-handle absolute z-20 grid touch-none select-none place-items-center ${PLACE[edge]}`}
    >
      <span aria-hidden className={`resize-line absolute ${upright ? "inset-y-0 w-0.5" : "inset-x-0 h-0.5"}`} />
      <span aria-hidden className={`resize-grip relative rounded-full ${upright ? "h-10 w-1.5" : "h-1.5 w-10"}`} />
    </div>
  );
}
