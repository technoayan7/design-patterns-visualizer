import { useRef, useState, type ReactNode } from "react";
import { ChevronsLeft, ChevronsRight, ChevronUp, Code2, Maximize2, Minimize2, Minus, PanelLeft, PanelRight } from "lucide-react";
import { setPanel, setPanelSize, usePanel, type PanelPart } from "../../lib/panel";
import { ResizeHandle } from "./ResizeHandle";

/** `wide`: beside the diagram on a large screen. `bottom`: below it. `beside`: a phone held sideways. */
export type PanelShape = "wide" | "bottom" | "beside";

interface Props {
  shape: PanelShape;
  /** Covers the diagram. */
  big: boolean;
  onBigChange: (big: boolean) => void;
  code: ReactNode;
  notes: ReactNode;
  /** Small screens show one of the two, picked with these tabs. */
  tabs?: ReactNode;
  showing?: "code" | "notes";
  /** Step buttons for the big view, where the diagram and its player are covered. */
  player: ReactNode;
}

const MIN_CODE = { below: 130, beside: 300 };
const MIN_NOTES = { below: 130, beside: 320 };

const FRAME: Record<PanelShape, { part: PanelPart; min: number; diagram: number; usual: string; smallest: string }> = {
  wide: { part: "side", min: 320, diagram: 340, usual: "w-[440px] max-xl:w-[380px]", smallest: "min-w-[320px]" },
  bottom: { part: "bottom", min: 160, diagram: 220, usual: "h-[44%] min-h-[240px] max-sm:h-[37%]", smallest: "min-h-[160px]" },
  beside: { part: "beside", min: 286, diagram: 260, usual: "w-[40%] min-w-[286px]", smallest: "min-w-[286px]" },
};

function PanelButton({ label, hint, onClick, children }: { label: string; hint?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={hint ? `${label} (${hint})` : label}
      className="grid size-7 shrink-0 place-items-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-50 max-lg:size-8"
    >
      {children}
    </button>
  );
}

/** The panel with the code and the explanation. It can be resized, minimized, moved and opened big. */
export function SidePanel({ shape, big, onBigChange, code, notes, tabs, showing, player }: Props) {
  const { sizes, onLeft, minimized } = usePanel();
  // The size under the pointer. It is saved when the reader lets go.
  const [dragged, setDragged] = useState<{ part: PanelPart; percent: number } | null>(null);
  const frame = useRef<HTMLElement>(null);
  const notesBox = useRef<HTMLDivElement>(null);

  const wide = shape === "wide";
  const left = wide && onLeft;
  const upright = shape !== "bottom";
  const small = minimized && !big;
  const { part, min, diagram, usual, smallest } = FRAME[shape];
  const sizeOf = (p: PanelPart) => (dragged?.part === p ? dragged.percent : sizes[p]);
  const resize = (p: PanelPart) => (percent: number, done: boolean) => {
    setDragged(done ? null : { part: p, percent });
    if (done) setPanelSize(p, percent);
  };

  const place = `${upright ? (left ? "border-r" : "border-l") : "border-t"} border-zinc-800/80 ${left ? "order-1" : "order-3"}`;

  if (small && upright) {
    const Open = left ? ChevronsRight : ChevronsLeft;
    return (
      <aside aria-label="Code and explanation" className={`flex h-full w-11 shrink-0 bg-zinc-950/70 ${place}`}>
        <button
          type="button"
          onClick={() => setPanel({ minimized: false })}
          aria-label="Show the panel"
          title={wide ? "Show the panel (C)" : "Show the panel"}
          className="flex w-full flex-col items-center gap-3 py-4 text-zinc-400 transition-colors hover:bg-zinc-800/60 hover:text-zinc-50"
        >
          <Open size={16} />
          <Code2 size={15} />
          <span className="text-[12px] font-medium [writing-mode:vertical-rl]">Code and explanation</span>
        </button>
      </aside>
    );
  }

  const size = sizeOf(part);
  const notesPart: PanelPart = big ? "notesBeside" : "notesBelow";
  const notesSize = sizeOf(notesPart);
  const minNotes = big ? MIN_NOTES.beside : MIN_NOTES.below;
  const usualNotes = big ? "w-[42%]" : "max-h-[52%] min-h-[260px]";

  return (
    <aside
      ref={frame}
      aria-label="Code and explanation"
      // While big, the frame keeps its place beside the diagram, so the diagram doesn't move behind it.
      className={`${big ? "" : "relative"} ${upright ? "h-full" : "w-full"} ${wide ? "shrink" : "shrink-0"} ${place} ${small ? "" : size ? smallest : usual}`}
      style={small || !size ? undefined : { [upright ? "width" : "height"]: `${size}%` }}
    >
      <div className={`@container flex flex-col backdrop-blur-md ${big ? "panel-big absolute inset-0 z-[15] bg-zinc-950" : `size-full ${wide ? "bg-zinc-950/70" : "bg-zinc-950/80"}`}`}>
        <div className="flex shrink-0 items-center gap-1 border-b border-zinc-800/80 px-3 py-1">
          {tabs ?? <span className="truncate pl-1 text-[12.5px] font-medium text-zinc-300">Code and explanation</span>}
          {big && <div className="mx-auto">{player}</div>}
          <div className="ml-auto flex items-center gap-0.5">
            {wide && !big && (
              <PanelButton label={left ? "Move to the right side" : "Move to the left side"} onClick={() => setPanel({ onLeft: !onLeft })}>
                {left ? <PanelRight size={15} /> : <PanelLeft size={15} />}
              </PanelButton>
            )}
            {!big && (
              <PanelButton label={small ? "Show the panel" : "Minimize the panel"} hint={wide ? "C" : undefined} onClick={() => setPanel({ minimized: !minimized })}>
                {small ? <ChevronUp size={16} /> : <Minus size={16} />}
              </PanelButton>
            )}
            <PanelButton label={big ? "Close the big view" : "Open big"} hint={wide ? (big ? "Esc" : "E") : undefined} onClick={() => onBigChange(!big)}>
              {big ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </PanelButton>
          </div>
        </div>

        {small ? null : showing ? (
          <div className="flex min-h-0 flex-1 flex-col">{showing === "code" ? code : notes}</div>
        ) : (
          <div className={`flex min-h-0 flex-1 ${big ? "" : "flex-col"}`}>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">{code}</div>
            <div
              ref={notesBox}
              className={`relative flex shrink-0 flex-col border-zinc-800/80 ${big ? "border-l" : "border-t"} ${notesSize ? "" : usualNotes}`}
              style={notesSize ? { [big ? "width" : "height"]: `${notesSize}%`, [big ? "minWidth" : "minHeight"]: minNotes } : undefined}
            >
              <ResizeHandle
                key={notesPart}
                label="Resize the explanation"
                target={notesBox}
                edge={big ? "left" : "top"}
                min={minNotes}
                neighbour={big ? MIN_CODE.beside : MIN_CODE.below}
                onResize={resize(notesPart)}
                onReset={() => setPanelSize(notesPart, null)}
              />
              {notes}
            </div>
          </div>
        )}
      </div>
      {!big && !small && (
        <ResizeHandle
          label="Resize the panel"
          target={frame}
          edge={upright ? (left ? "right" : "left") : "top"}
          min={min}
          neighbour={diagram}
          onResize={resize(part)}
          onReset={() => setPanelSize(part, null)}
        />
      )}
    </aside>
  );
}
