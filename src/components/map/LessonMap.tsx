import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, RotateCw, ZoomIn } from "lucide-react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { today } from "../../lib/day";
import { daysLeft, isDue, strengthOf, type Memory } from "../../lib/memory";
import { VIEW_INFO } from "../../lib/pages";
import { PATHS, getPath, lessonsOf, nextLesson, type PathId } from "../../lib/paths";
import { setDone, setPath, useProgress } from "../../lib/progress";
import { idOf, lessonUrl, mapUrl, zoomUrl } from "../../lib/site";
import { read, save } from "../../lib/storage";
import { CATEGORY_META, ink } from "../../lib/theme";
import { loadLesson } from "../../patterns";
import { LESSONS, isPatternId, lessonInfo } from "../../patterns/catalog";
import type { PatternDefinition, PatternId } from "../../patterns/types";
import { PRIMARY, SECONDARY } from "../layout/buttons";
import { SiteHeader } from "../layout/SiteHeader";
import { Night } from "../night/Night";
import { SkyMap, type Star } from "./SkyMap";
import { NEIGHBOURS, layoutMap } from "./layout";

/** The lessons that were lit on the last visit, so new ones can light up in front of you. */
const SEEN_KEY = "dpv-map-seen";

const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);

function lessonInUrl(): PatternId | null {
  const id = idOf(new URLSearchParams(window.location.search).get("at") ?? "");
  return isPatternId(id) ? id : null;
}

function memoryText(memory: Memory | undefined) {
  if (!memory) return "You haven't learned this one yet. Its light is off.";
  const day = today();
  const ago = day - memory.day;
  const when = ago <= 0 ? "today" : ago === 1 ? "yesterday" : `${days(ago)} ago`;
  if (isDue(memory, day)) return `You learned this ${when}. Its light is almost out, so look at it again.`;
  return `You learned this ${when}. Its light lasts ${days(daysLeft(memory, day))} more.`;
}

/** What the map says about one lesson. */
function LessonPanel({ id, memory, onSelect }: { id: PatternId; memory: Memory | undefined; onSelect: (id: PatternId | null) => void }) {
  const lesson = lessonInfo(id);
  const { color, label } = CATEGORY_META[lesson.category];
  const [loaded, setLoaded] = useState<PatternDefinition | null>(null);
  useEffect(() => {
    let current = true;
    // Without the notes, the names of the linked lessons are still there.
    void loadLesson(id).then(
      (l) => current && setLoaded(l),
      () => {},
    );
    return () => void (current = false);
  }, [id]);
  const notes = new Map(loaded?.guide?.related.map((r) => [r.id, r.note]));
  const near = [...NEIGHBOURS[id]].toSorted((a, b) => Number(notes.has(b)) - Number(notes.has(a)));

  return (
    <>
      <button type="button" onClick={() => onSelect(null)} className="-ml-1 mb-3 inline-flex items-center gap-1.5 self-start rounded-lg px-1 py-1 text-[14px] text-zinc-300 hover:text-zinc-50">
        <ArrowLeft size={16} aria-hidden /> Whole map
      </button>
      <p className="text-[14px] font-medium" style={{ color: ink(color) }}>
        {label}
      </p>
      <h1 className="mt-0.5 text-balance text-[22px] font-semibold leading-tight tracking-tight text-zinc-50 lg:text-[27px]">
        {lesson.name}
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-zinc-300">{lesson.tagline}.</p>
      <p className="mt-2 text-[14.5px] leading-relaxed text-zinc-400" aria-live="polite">
        {memoryText(memory)}
      </p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        <a href={lessonUrl(id)} className={PRIMARY}>
          {memory ? "Play it again" : "Open the lesson"} <ArrowRight size={17} aria-hidden />
        </a>
        <button type="button" aria-pressed={!!memory} onClick={() => setDone(id, !memory)} className={SECONDARY}>
          {memory && <Check size={16} aria-hidden />} I know this
        </button>
        {id === "paymentSystem" && (
          <a href={zoomUrl()} className={SECONDARY}>
            <ZoomIn size={17} aria-hidden /> Go inside
          </a>
        )}
      </div>
      <h2 className="mt-7 border-t border-zinc-800 pt-5 text-[15px] font-semibold text-zinc-100">Linked to</h2>
      <ul className="mt-1">
        {near.map((n) => (
          <li key={n}>
            <button type="button" onClick={() => onSelect(n)} className="group grid w-full grid-cols-[auto_1fr] gap-x-3 rounded-lg py-2 text-left">
              <span aria-hidden className="mt-1.5 size-2.5 rounded-full" style={{ background: CATEGORY_META[lessonInfo(n).category].color }} />
              <span className="text-[14.5px] font-medium text-zinc-200 group-hover:text-zinc-50">{lessonInfo(n).name}</span>
              <span className="col-start-2 text-[14px] leading-snug text-zinc-400">{notes.get(n) ?? `${lessonInfo(n).tagline}.`}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

const LEGEND = [
  { label: "Not learned yet", dot: "border-2 border-sky-500/60" },
  { label: "Learned", dot: "bg-sky-500 shadow-[0_0_10px_2px_rgb(14_165_233/0.6)]" },
  { label: "Time to review", dot: "border-2 border-dashed border-sky-500 bg-sky-500/20" },
];

export default function LessonMap() {
  const phone = useMediaQuery("(max-width: 1023px)");
  const layout = useMemo(() => layoutMap(phone ? 7 : 11), [phone]);
  const { memory, done, path: saved } = useProgress();
  const [selected, setSelected] = useState(lessonInUrl);
  const [hovered, setHovered] = useState<PatternId | null>(null);
  // "Everything" is the whole map, so there is no path to show.
  const goal = saved === "all" ? null : saved;
  const path = useMemo(() => (goal ? lessonsOf(getPath(goal)) : []), [goal]);
  const next = nextLesson(getPath(goal ?? "all"), done);

  const [seen] = useState(() => new Set((read(SEEN_KEY) ?? "").split(",")));
  useEffect(() => save(SEEN_KEY, [...done].join()), [done]);

  const stars = useMemo(() => {
    const day = today();
    const starOf = (id: PatternId): Star => {
      const m = memory[id];
      const at = path.indexOf(id);
      return { strength: m ? strengthOf(m, day) : null, number: at >= 0 ? at + 1 : undefined, next: at >= 0 && id === next, fresh: !!m && !seen.has(id) };
    };
    return Object.fromEntries(LESSONS.map(({ id }) => [id, starOf(id)])) as Record<PatternId, Star>;
  }, [memory, path, next, seen]);
  const due = LESSONS.filter(({ id }) => stars[id].strength === 0).map((l) => l.id);

  const panel = useRef<HTMLElement>(null);
  const select = useCallback((id: PatternId | null) => {
    setSelected(id);
    setHovered(null);
    window.history.replaceState(null, "", mapUrl(id ?? undefined));
    panel.current?.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    document.title = VIEW_INFO.map.title;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=dialog]") && select(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select]);

  const goals: Array<{ id: PathId; name: string }> = PATHS.map((p) => ({ id: p.id, name: p.id === "all" ? "No goal, show everything" : p.name }));

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--canvas)] text-zinc-300">
      <SiteHeader view="map" full />
      <main className="flex min-h-0 flex-1 flex-col border-t border-zinc-800 lg:flex-row sideways:flex-row">
        <Night className="relative min-h-0 flex-[11] overflow-hidden lg:flex-1">
          <SkyMap key={phone ? "phone" : "wide"} layout={layout} stars={stars} path={path} selected={selected} hovered={hovered} onHover={setHovered} onSelect={select} />
        </Night>

        <section ref={panel} aria-label="About the map" className="scroll-thin flex min-h-0 flex-[9] flex-col overflow-y-auto border-t border-zinc-800 px-5 py-5 sm:px-7 sideways:border-l sideways:border-t-0 lg:w-[380px] lg:flex-none lg:border-l lg:border-t-0 lg:py-7">
          {selected ? (
            <LessonPanel key={selected} id={selected} memory={memory[selected]} onSelect={select} />
          ) : (
            <>
              <h1 className="text-balance text-[22px] font-semibold leading-tight tracking-tight text-zinc-50 lg:text-[27px]">Your map of software design</h1>
              <p className="mt-3 text-[15px] leading-relaxed text-zinc-300">
                Think of a city at night. Every idea you learn switches on a light. Lights slowly fade, because we all forget. Look again, and they shine longer.
              </p>
              <p className="mt-3 text-[15px] text-zinc-100" aria-live="polite">
                <span className="font-semibold">
                  {done.size} of {LESSONS.length} lights on
                </span>
                {due.length > 0 && `, ${due.length} to review`}
              </p>

              <div className="mt-4 flex flex-wrap gap-2.5">
                {due.length > 0 && (
                  <a href={lessonUrl(due[0])} className={PRIMARY}>
                    <RotateCw size={16} aria-hidden /> Review {lessonInfo(due[0]).name}
                  </a>
                )}
                {next && (
                  <a href={lessonUrl(next)} className={due.length > 0 ? SECONDARY : PRIMARY}>
                    {done.size === 0 ? "Start" : "Next"}: {lessonInfo(next).name} <ArrowRight size={17} aria-hidden />
                  </a>
                )}
              </div>

              <fieldset className="mt-7 border-t border-zinc-800 pt-5">
                <legend className="sr-only">Your goal</legend>
                <p aria-hidden className="text-[15px] font-semibold text-zinc-100">
                  Pick a goal, and your path lights up
                </p>
                <div className="mt-2">
                  {goals.map(({ id, name }) => (
                    <label key={id} className="flex cursor-pointer items-center gap-3 py-1.5 text-[14.5px] text-zinc-200 hover:text-zinc-50">
                      <input type="radio" name="goal" checked={(goal ?? "all") === id} onChange={() => setPath(id)} className="size-4 accent-[var(--color-zinc-100)]" />
                      {name}
                    </label>
                  ))}
                </div>
              </fieldset>

              <ul aria-label="What the dots mean" className="mt-auto flex flex-wrap gap-x-5 gap-y-2 pt-7 text-[13.5px] text-zinc-400">
                {LEGEND.map(({ label, dot }) => (
                  <li key={label} className="flex items-center gap-2">
                    <span aria-hidden className={`size-3.5 rounded-full ${dot}`} /> {label}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
