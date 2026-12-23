import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, Code2, Pause, Play, RotateCcw, ZoomOut } from "lucide-react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { VIEW_INFO } from "../../lib/pages";
import { readingMs } from "../../lib/pace";
import { lessonUrl, zoomUrl } from "../../lib/site";
import { CATEGORY_META, ink } from "../../lib/theme";
import { lessonInfo } from "../../patterns/catalog";
import { paymentSystem } from "../../patterns/paymentSystem";
import type { Lang } from "../../patterns/types";
import { placeOnGrid } from "../../zoom/grid";
import { paymentWorld as world } from "../../zoom/payment";
import { CodePanel } from "../inspector/CodePanel";
import { explained } from "../inspector/rich";
import { travelledLines } from "../flow/flowTypes";
import { PRIMARY, SECONDARY } from "../layout/buttons";
import { SiteHeader } from "../layout/SiteHeader";
import { Night } from "../night/Night";
import { ZoomStage, type Flight } from "./ZoomStage";

/** Where you are: the whole system, inside a box, or at its code. */
interface Place {
  box: string | null;
  code: boolean;
}

const GAP = { wide: { x: 120, y: 92 }, phone: { x: 44, y: 60 } };
const SYSTEM = paymentSystem.build(paymentSystem.defaultConfig);
const boxTitle = (id: string) => SYSTEM[0].nodes.find((n) => n.id === id)?.data.title ?? id;
const roomOf = (box: string | null) => world.rooms.find((r) => r.box === box);

function readPlace(): Place {
  const params = new URLSearchParams(window.location.search);
  const box = roomOf(params.get("in"))?.box ?? null;
  return { box, code: !!box && params.has("code") };
}

const depthOf = (p: Place) => (p.code ? 2 : p.box ? 1 : 0);

/** The flight between two places. */
function flightOf(from: Place, to: Place): Flight {
  const [a, b] = [depthOf(from), depthOf(to)];
  if (a === b) return { to: "none" };
  const outer = a < b ? from : to;
  const inner = a < b ? to : from;
  const box = depthOf(outer) === 0 ? inner.box : roomOf(outer.box)?.codeBox;
  return { to: a < b ? "in" : "out", box: box ?? undefined };
}

export default function Zoom() {
  const phone = useMediaQuery("(max-width: 1023px)");
  const [{ place, flight }, setView] = useState<{ place: Place; flight: Flight }>(() => ({ place: readPlace(), flight: { to: "none" } }));
  const [lang, setLang] = useState<Lang>("python");
  const [visited, setVisited] = useState<ReadonlySet<string>>(new Set());
  const heading = useRef<HTMLHeadingElement>(null);

  const room = roomOf(place.box);
  const layout = phone ? "phone" : "wide";
  const steps = useMemo(() => {
    const placed = placeOnGrid(room?.steps ?? SYSTEM, (room ?? world).place[layout], GAP[layout]);
    // On a small screen, the words on the lines are too small to read.
    return phone ? placed.map((s) => ({ ...s, edges: s.edges.map((e) => ({ ...e, label: undefined })) })) : placed;
  }, [room, layout, phone]);

  const reduceMotion = useReducedMotion();
  const [at, setAt] = useState({ index: 0, playing: !reduceMotion });
  const index = Math.min(at.index, steps.length - 1);
  const step = steps[index];
  const travelled = useMemo(() => travelledLines(steps, index), [steps, index]);
  const last = index === steps.length - 1;
  const playing = at.playing && !last;
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setAt({ index: index + 1, playing: true }), readingMs(step));
    return () => window.clearTimeout(timer);
  }, [playing, index, step]);

  /** Moves the camera. Going between a room and its code keeps the step you are on. */
  const show = useCallback((next: Place) => {
    setView((now) => ({ place: next, flight: flightOf(now.place, next) }));
    if (next.box) setVisited((v) => new Set(v).add(next.box!));
  }, []);
  const shownBox = useRef(place.box);
  useEffect(() => {
    if (shownBox.current === place.box) return;
    shownBox.current = place.box;
    setAt({ index: 0, playing: !!place.box && !reduceMotion });
    heading.current?.focus({ preventScroll: true });
  }, [place.box, reduceMotion]);

  const go = useCallback(
    (next: Place) => {
      window.history.pushState(null, "", zoomUrl(next.box ?? undefined, next.code));
      show(next);
    },
    [show],
  );
  useEffect(() => {
    const back = () => show(readPlace());
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [show]);
  useEffect(() => {
    document.title = VIEW_INFO.zoom.title;
  }, []);

  const out = useCallback(() => go(place.code ? { box: place.box, code: false } : { box: null, code: false }), [go, place]);
  const depth = depthOf(place);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && depth > 0 && !document.querySelector("[role=dialog]")) out();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [depth, out]);

  const info = lessonInfo(room?.lesson ?? world.lesson);
  const accent = CATEGORY_META[info.category].color;
  const doors = room ? [{ box: room.codeBox, label: "Zoom into the code" }] : world.rooms.map((r) => ({ box: r.box, label: `Zoom into ${boxTitle(r.box)}: ${r.title}` }));
  const crumbs: Array<{ label: string; place: Place }> = [
    { label: "Payment system", place: { box: null, code: false } },
    ...(room ? [{ label: boxTitle(room.box), place: { box: room.box, code: false } }] : []),
    ...(place.code ? [{ label: "Code", place }] : []),
  ];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--canvas)] text-zinc-300">
      <SiteHeader full />
      <main className="flex min-h-0 flex-1 flex-col border-t border-zinc-800 lg:flex-row sideways:flex-row">
        <Night className="relative min-h-0 flex-[11] overflow-hidden lg:flex-1" stars>
          <AnimatePresence custom={flight} initial={false}>
            {place.code && room ? (
              <motion.div
                key="code"
                initial={{ opacity: 0, scale: 0.55 }}
                animate={{ opacity: 1, scale: 1, transition: { duration: 0.5, delay: 0.25, ease: "easeOut" } }}
                exit={{ opacity: 0, scale: 0.55, transition: { duration: 0.35 } }}
                className="absolute inset-0 grid place-items-center px-3 pb-3 pt-14 sm:px-8 sm:pb-8"
              >
                <div className="flex size-full [&>section]:min-w-0 max-h-[860px] max-w-[980px] overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900">
                  <CodePanel source={room.code} codeTag={step.codeTag} lang={lang} onLangChange={setLang} accent={accent} fileName={room.lesson} onSeekTag={(tag) => setAt({ index: steps.findIndex((s) => s.codeTag === tag), playing: false })} />
                </div>
              </motion.div>
            ) : (
              <ZoomStage
                key={place.box ?? "system"}
                step={step}
                stepKey={`${place.box}:${index}`}
                accent={accent}
                travelled={travelled}
                arrival={flight}
                doors={doors}
                onEnter={(box) => go(room ? { box: room.box, code: true } : { box, code: false })}
                label={room ? `Inside ${boxTitle(room.box)}` : "The payment system"}
              />
            )}
          </AnimatePresence>

          <nav aria-label="Where you are" className="absolute inset-x-3 top-3 z-10 sm:inset-x-5 sm:top-4">
            <ol className="glass flex w-fit max-w-full items-center rounded-xl px-1.5 py-1 text-[13.5px]">
              {crumbs.map((c, i) => (
                <li key={c.label} className="flex min-w-0 items-center">
                  {i > 0 && <ChevronRight size={14} aria-hidden className="shrink-0 text-zinc-500" />}
                  {i === crumbs.length - 1 ? (
                    <span aria-current="location" className="truncate px-2 py-1 font-semibold text-zinc-50">
                      {c.label}
                    </span>
                  ) : (
                    <button type="button" onClick={() => go(c.place)} className="truncate rounded-lg px-2 py-1 text-zinc-300 hover:text-zinc-50">
                      {c.label}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        </Night>

        <section aria-label="What you see" className="scroll-thin flex min-h-0 flex-[9] flex-col overflow-y-auto border-t border-zinc-800 px-5 py-5 sm:px-7 sideways:border-l sideways:border-t-0 lg:w-[400px] lg:flex-none lg:border-l lg:border-t-0 lg:py-7">
          <h1 ref={heading} tabIndex={-1} className="text-balance text-[22px] font-semibold leading-tight tracking-tight text-zinc-50 outline-none lg:text-[27px]">
            {room ? room.title : "Go inside a payment system"}
          </h1>
          {room ? (
            <p className="mt-3 text-[15px] leading-relaxed text-zinc-300">
              <span className="font-semibold" style={{ color: ink(accent) }}>
                Like in real life:
              </span>{" "}
              {room.example}
            </p>
          ) : (
            <p className="mt-3 text-[15px] leading-relaxed text-zinc-400">This is what happens when you pay in an online shop. Tap a box with a plus to see how it works inside. Tap once more to see its code.</p>
          )}

          <div className="mt-5 border-t border-zinc-800 pt-5" aria-live="polite">
            <p className="text-[13.5px] text-zinc-400">
              Step {index + 1} of {steps.length}
            </p>
            <h2 className="mt-1 text-[17px] font-semibold leading-snug text-zinc-100">{step.title}</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-zinc-300">{explained(step.narrative, accent)}</p>
            <p className="mt-2 text-[14.5px] leading-relaxed text-zinc-400 max-lg:hidden">{explained(step.insight, accent)}</p>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button type="button" onClick={() => setAt({ index: index - 1, playing: false })} disabled={index === 0} aria-label="Previous step" className={`${SECONDARY} !px-3`}>
              <ChevronLeft size={18} />
            </button>
            <button type="button" onClick={() => setAt({ index: index + 1, playing: false })} disabled={last} aria-label="Next step" className={`${SECONDARY} !px-3`}>
              <ChevronRight size={18} />
            </button>
            <button type="button" onClick={() => setAt(last ? { index: 0, playing: true } : { index, playing: !playing })} className={SECONDARY}>
              {last ? <RotateCcw size={16} aria-hidden /> : playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
              {last ? "Again" : playing ? "Pause" : "Play"}
            </button>
          </div>

          <div className="mt-auto pt-6">
            {room ? (
              <>
                <div className="flex flex-wrap gap-2.5">
                  {!place.code && (
                    <button type="button" onClick={() => go({ box: room.box, code: true })} className={PRIMARY}>
                      <Code2 size={17} aria-hidden /> Zoom into the code
                    </button>
                  )}
                  <button type="button" onClick={out} className={place.code ? PRIMARY : SECONDARY}>
                    <ZoomOut size={17} aria-hidden /> Zoom out
                  </button>
                </div>
                <a href={lessonUrl(room.lesson)} className="mt-4 inline-flex items-center gap-1.5 text-[14.5px] font-medium text-zinc-200 underline-offset-4 hover:text-zinc-50 hover:underline">
                  Learn this idea: {info.name} <ArrowRight size={15} aria-hidden />
                </a>
              </>
            ) : (
              <>
                <p className="text-[14px] text-zinc-400">Rooms you can visit</p>
                <ul className="mt-2 space-y-1">
                  {world.rooms.map((r) => (
                    <li key={r.box}>
                      <button type="button" onClick={() => go({ box: r.box, code: false })} className="group flex w-full items-center gap-3 rounded-lg py-1.5 text-left text-[14.5px] text-zinc-200 hover:text-zinc-50">
                        <span aria-hidden className="size-2.5 shrink-0 rounded-full border-2" style={{ borderColor: accent, background: visited.has(r.box) ? accent : "transparent" }} />
                        <span className="min-w-0 flex-1">
                          {r.title}
                          {visited.has(r.box) && <span className="sr-only"> (visited)</span>}
                        </span>
                        <ArrowRight size={16} aria-hidden className="shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
