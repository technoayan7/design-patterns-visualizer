import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";

export interface MenuItem {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
}

/** Phones: the actions that don't fit in the top bar, each with its name; `children` go below them. */
export function MoreMenu({ items, children }: { items: MenuItem[]; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative sm:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="More"
        className="grid size-9 place-items-center rounded-xl border border-zinc-800 text-zinc-300"
      >
        <Ellipsis size={17} />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-64 rounded-xl border border-zinc-700 bg-zinc-900 p-1.5 shadow-2xl">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[14px] text-zinc-200 hover:bg-zinc-800"
            >
              <span className="text-zinc-400">{item.icon}</span>
              {item.label}
            </button>
          ))}
          {children && <div className="mt-1.5 border-t border-zinc-700 p-1.5 pt-3">{children}</div>}
        </div>
      )}
    </div>
  );
}
