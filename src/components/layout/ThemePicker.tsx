import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { THEMES, type Theme } from "../../lib/themeMode";

interface Props {
  theme: Theme;
  onPick: (theme: Theme) => void;
}

/** A tiny lesson drawn in the theme's own colours: `data-theme` re-maps them for everything inside. */
function Preview({ id }: { id: Theme }) {
  return (
    <span data-theme={id} aria-hidden className="flex h-12 w-full items-center justify-center gap-1.5 bg-[var(--canvas)]">
      <span className="flex h-6 w-8 flex-col justify-center gap-1 rounded-[5px] border border-[var(--node-border)] bg-zinc-900 px-1.5">
        <span className="h-0.5 w-full rounded bg-zinc-200" />
        <span className="h-0.5 w-2/3 rounded bg-zinc-500" />
      </span>
      <span className="h-px w-2.5 bg-sky-400" />
      <span className="flex h-6 w-8 flex-col justify-center gap-1 rounded-[5px] border border-sky-400 bg-zinc-900 px-1.5">
        <span className="h-0.5 w-full rounded bg-zinc-200" />
        <span className="h-0.5 w-2/3 rounded bg-sky-400" />
      </span>
    </span>
  );
}

/** Every theme as a small picture; the page changes at once, so it stays open to compare. */
export function ThemeGrid({ theme, onPick }: Props) {
  return (
    <fieldset aria-label="Theme" className="grid min-w-0 grid-cols-2 gap-2">
      {THEMES.map(({ id, name, hint }) => (
        <button
          key={id}
          type="button"
          onClick={() => onPick(id)}
          aria-pressed={theme === id}
          title={hint}
          className={`overflow-hidden rounded-xl border text-left transition-colors ${theme === id ? "border-sky-400" : "border-zinc-700 hover:border-zinc-500"}`}
        >
          <Preview id={id} />
          <span className="flex items-center justify-between border-t border-zinc-700 px-2.5 py-1.5 text-[13px] font-medium text-zinc-100">
            {name}
            {theme === id && <Check size={14} aria-hidden />}
          </span>
        </button>
      ))}
    </fieldset>
  );
}

export function ThemePicker({ theme, onPick, className = "" }: Props & { className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Choose a theme"
        title="Choose a theme (T switches light and dark)"
        className="grid size-9 place-items-center rounded-xl border border-zinc-800 text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100"
      >
        <Palette size={16} />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-72 rounded-2xl border border-zinc-700 bg-zinc-900 p-3 shadow-2xl">
          <ThemeGrid theme={theme} onPick={onPick} />
        </div>
      )}
    </div>
  );
}
