import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Check, Search } from "lucide-react";
import { useProgress } from "../../lib/progress";
import { searchLessons, searchTopics } from "../../lib/search";
import { courseUrl, lessonUrl } from "../../lib/site";
import { CATEGORY_META } from "../../lib/theme";
import type { PatternId } from "../../patterns/types";

const EXAMPLES = ["lock", "JWT", "slow query", "Uber"];

interface Props {
  /** Opens the lesson without leaving the page. Without it, results are plain links. */
  onSelect?: (id: PatternId) => void;
  /** `field` looks like a search box, `icon` is a square button. */
  look?: "field" | "icon";
  className?: string;
}

/** Search for a lesson from anywhere: click it, or press `/` or Ctrl/⌘ K. */
export function SearchButton({ onSelect, look = "icon", className = "" }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const { done } = useProgress();
  const results = searchLessons(query);
  const topics = searchTopics(query);

  const open = () => {
    setQuery("");
    dialog.current?.showModal();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || ["INPUT", "TEXTAREA"].includes(e.target.tagName));
      const wanted = (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey));
      if (!wanted || dialog.current?.open) return;
      e.preventDefault();
      setQuery("");
      dialog.current?.showModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ↑ and ↓ walk through the results, and Enter in the search box opens the first one.
  useEffect(() => {
    const box = dialog.current;
    if (!box) return;
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation(); // keys pressed in here must not also play, reset or switch the lesson behind it
      const input = box.querySelector("input");
      const stops = [input, ...box.querySelectorAll<HTMLElement>("[data-result]")];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        stops[(at + (e.key === "ArrowDown" ? 1 : -1) + stops.length) % stops.length]?.focus();
      }
      if (e.key === "Enter" && at === 0) stops[1]?.click();
    };
    const onBackdrop = (e: MouseEvent) => e.target === box && box.close();
    box.addEventListener("keydown", onKey);
    box.addEventListener("click", onBackdrop);
    return () => {
      box.removeEventListener("keydown", onKey);
      box.removeEventListener("click", onBackdrop);
    };
  }, []);

  const onPick = (e: ReactMouseEvent<HTMLAnchorElement>, id: PatternId) => {
    if (!onSelect || e.metaKey || e.ctrlKey || e.shiftKey) return; // a plain link, or a new tab
    e.preventDefault();
    dialog.current?.close();
    onSelect(id);
  };

  return (
    <>
      {look === "field" ? (
        <button
          type="button"
          onClick={open}
          aria-label="Search lessons"
          className={`flex h-9 items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900/60 px-3 text-[13.5px] text-zinc-400 transition-colors hover:border-zinc-500 hover:text-zinc-200 ${className}`}
        >
          <Search size={15} aria-hidden /> Search
          <kbd className="ml-auto rounded border border-zinc-700 px-1.5 text-[11px] leading-5">/</kbd>
        </button>
      ) : (
        <button
          type="button"
          onClick={open}
          aria-label="Search lessons"
          title="Search lessons (/)"
          className={`grid size-9 shrink-0 place-items-center rounded-xl border border-zinc-800 text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100 ${className}`}
        >
          <Search size={16} />
        </button>
      )}

      <dialog
        ref={dialog}
        aria-label="Search lessons"
        className="mx-auto mt-[12vh] w-[min(600px,calc(100vw-24px))] rounded-2xl border border-zinc-700 bg-zinc-900 p-0 text-zinc-200 shadow-2xl backdrop:bg-black/60"
      >
        <div className="flex items-center gap-3 border-b border-zinc-800 px-4">
          <Search size={18} className="shrink-0 text-zinc-400" aria-hidden />
          <input
            type="text"
            aria-label="Search lessons"
            autoComplete="off"
            spellCheck={false}
            placeholder="What do you want to learn?"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-14 min-w-0 flex-1 bg-transparent text-[16px] text-zinc-50 outline-none placeholder:text-zinc-500"
          />
          <button type="button" onClick={() => dialog.current?.close()} className="rounded-lg border border-zinc-700 px-2 py-1 text-[12px] text-zinc-300 hover:border-zinc-500">
            Close
          </button>
        </div>

        <ul aria-label="Lessons and topics found" className="scroll-thin max-h-[50vh] overflow-y-auto empty:hidden">
          {results.map((l) => (
            <li key={l.id}>
              <a
                href={lessonUrl(l.id)}
                data-result
                onClick={(e) => onPick(e, l.id)}
                className="flex items-center gap-3 px-4 py-2.5 -outline-offset-2 hover:bg-zinc-800 focus-visible:bg-zinc-800"
              >
                <span className="size-2 shrink-0 rounded-full" style={{ background: CATEGORY_META[l.category].color }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium text-zinc-100">{l.name}</span>
                  <span className="block text-[13px] text-zinc-400">{l.tagline}</span>
                </span>
                {done.has(l.id) && <Check size={16} className="shrink-0 text-emerald-400 light:text-emerald-600" aria-label="Done" />}
              </a>
            </li>
          ))}
          {topics.length > 0 && <li className="px-4 pb-1 pt-3 text-[12.5px] font-medium text-zinc-500">Short topics</li>}
          {topics.map(({ course, topic }) => (
            <li key={`${course.id}/${topic.id}`}>
              <a href={courseUrl(course.id, topic.id)} data-result onClick={() => dialog.current?.close()} className="flex items-center gap-3 px-4 py-2 -outline-offset-2 hover:bg-zinc-800 focus-visible:bg-zinc-800">
                <span className="size-2 shrink-0 rounded-full" style={{ background: course.color }} aria-hidden />
                <span className="min-w-0 flex-1 text-[14.5px] text-zinc-200">{topic.name}</span>
                <span className="shrink-0 text-[13px] text-zinc-400">{course.name}</span>
              </a>
            </li>
          ))}
        </ul>
        <div aria-live="polite" className="px-4 py-3 text-[13.5px] text-zinc-400 empty:hidden">
          {query.trim() === "" ? (
            <span className="flex flex-wrap items-center gap-2">
              Try
              {EXAMPLES.map((word) => (
                <button key={word} type="button" onClick={() => setQuery(word)} className="rounded-lg border border-zinc-700 px-2.5 py-1 text-zinc-200 hover:border-zinc-500">
                  {word}
                </button>
              ))}
            </span>
          ) : results.length + topics.length === 0 ? (
            `Nothing matches "${query.trim()}". Try one shorter word.`
          ) : null}
        </div>
      </dialog>
    </>
  );
}
