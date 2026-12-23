import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, Power, RotateCcw } from "lucide-react";
import { clockOf, type ChapterId } from "../../journey/foodOrder";
import { VIEW_INFO } from "../../lib/pages";
import { lessonUrl } from "../../lib/site";
import { lessonInfo } from "../../patterns/catalog";
import { PRIMARY } from "../layout/buttons";
import { SiteHeader } from "../layout/SiteHeader";
import { createStage, type Stage } from "./stage";

const ICON_BUTTON = "grid size-11 shrink-0 place-items-center rounded-full text-zinc-200 transition-colors hover:bg-white/10 hover:text-zinc-50 disabled:opacity-35 disabled:hover:bg-transparent";
/** With less motion there is no flight: every chapter is one still picture, just before its end. */
const STILL = 0.4;

export default function FoodOrder() {
  const calm = !!useReducedMotion();
  const [off, setOff] = useState(false);
  const clock = useMemo(() => clockOf(off), [off]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(!calm);
  const [over, setOver] = useState(false);

  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage>(null);
  const time = useRef(0);
  const clockNow = useRef(clock);

  /** Every frame, so it writes to the page itself; React only hears about a new chapter. */
  const onTime = useCallback((t: number) => {
    time.current = t;
    const { total, indexAt } = clockNow.current;
    if (slider.current) slider.current.value = String(t);
    if (bar.current) bar.current.style.width = `${(t / total) * 100}%`;
    if (knob.current) knob.current.style.left = `${(t / total) * 100}%`;
    setIndex(indexAt(t));
    if (t < total) setOver(false);
  }, []);
  useEffect(() => {
    document.title = VIEW_INFO.foodOrder.title;
    const made = createStage(canvas.current!, area.current!, onTime, () => {
      setPlaying(false);
      setOver(true);
    });
    stage.current = made;
    return () => made.destroy();
  }, [onTime]);
  useEffect(() => stage.current?.play(playing), [playing]);

  const goTo = (next: number, on = clock) => {
    const { startOf, chapters, total } = on;
    const chapter = chapters[Math.min(Math.max(next, 0), chapters.length - 1)];
    const start = startOf(chapter.id);
    stage.current?.seek(calm ? Math.min(total, start + chapter.seconds - STILL) : start, calm);
    setPlaying(!calm);
  };
  useEffect(() => {
    if (calm) stage.current?.seek(2, true);
  }, [calm]);

  const switchKitchen = () => {
    const next = clockOf(!off);
    const from: ChapterId = off ? "cook" : "dark";
    clockNow.current = next;
    stage.current?.setClock(next);
    setOff(!off);
    goTo(next.chapters.findIndex((c) => c.id === from), next);
  };
  const toggle = () => {
    if (over) goTo(0);
    else setPlaying(!playing);
  };
  const act = useRef({ toggle, goTo, index });
  useEffect(() => {
    act.current = { toggle, goTo, index };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("button, a, input, [role=dialog]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const { toggle: play, goTo: go, index: at } = act.current;
      if (e.key === " " && !calm) play();
      else if (e.key === "ArrowRight") go(at + 1);
      else if (e.key === "ArrowLeft") go(at - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [calm]);

  const chapter = clock.chapters[Math.min(index, clock.chapters.length - 1)];
  const last = index === clock.chapters.length - 1;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--canvas)] text-zinc-300">
      <SiteHeader full />
      {/* The journey is always at night, whatever theme the site has. */}
      <main data-theme="midnight" className="relative isolate flex min-h-0 flex-1 flex-col overflow-hidden bg-[#070b16] text-zinc-200">
        <canvas ref={canvas} data-chapter={chapter.id} aria-hidden className="absolute inset-0 -z-10 size-full" />

        <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row sideways:flex-row">
          <section aria-label="What happens" aria-live="polite" className="relative h-[214px] shrink-0 px-5 sm:px-10 lg:h-auto lg:w-[clamp(340px,33vw,480px)] lg:pl-14 lg:pr-0 sideways:h-auto sideways:w-[42%] sideways:pl-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${chapter.id}${off}`}
                initial={{ opacity: 0, y: 22 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.2, 0.8, 0.2, 1] } }}
                exit={{ opacity: 0, y: -14, transition: { duration: 0.18 } }}
                className="flex h-full flex-col lg:justify-center sideways:justify-center"
              >
                <h1 className="text-balance text-[27px] font-semibold leading-[1.08] tracking-tight text-white sm:text-[34px] lg:text-[clamp(38px,3.7vw,54px)] sideways:text-[24px]">{chapter.title}</h1>
                <p className="mt-2.5 max-w-[44ch] text-[16px] leading-relaxed text-zinc-300 lg:mt-5 lg:text-[19px] sideways:text-[15px]">{chapter.text}</p>
                {last && !off ? (
                  <button type="button" onClick={switchKitchen} className={`${PRIMARY} mt-3 w-fit lg:mt-7`}>
                    <Power size={17} aria-hidden /> Switch the kitchen off
                  </button>
                ) : (
                  chapter.lesson && (
                    <a href={lessonUrl(chapter.lesson)} className="mt-3 w-fit text-[15px] font-medium text-zinc-100 underline decoration-zinc-600 underline-offset-[6px] hover:text-white hover:decoration-zinc-300 lg:mt-7">
                      Learn this idea: {lessonInfo(chapter.lesson).name} <ArrowRight size={15} aria-hidden className="mb-0.5 inline" />
                    </a>
                  )
                )}
              </motion.div>
            </AnimatePresence>
          </section>
          <div ref={area} className="m-2 min-h-0 min-w-0 flex-1 lg:m-4" />
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 pb-3 sm:px-8 sm:pb-6 lg:flex-nowrap lg:px-12 sideways:flex-nowrap sideways:pb-2">
          <button type="button" onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="Previous part" className={ICON_BUTTON}>
            <ChevronLeft size={21} />
          </button>
          {!calm && (
            <button type="button" onClick={toggle} aria-label={over ? "Watch again" : playing ? "Pause" : "Play"} className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-[#070b16] transition-transform hover:scale-105 active:scale-95">
              {over ? <RotateCcw size={20} /> : playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="translate-x-px" />}
            </button>
          )}
          <button type="button" onClick={() => goTo(index + 1)} disabled={last} aria-label="Next part" className={ICON_BUTTON}>
            <ChevronRight size={21} />
          </button>

          <div className="relative mx-2 flex h-11 min-w-0 flex-1 items-center gap-1 max-lg:order-first max-lg:basis-full sideways:order-none sideways:basis-0">
            <div className="relative flex h-1.5 w-full gap-1">
              {clock.chapters.map((c, i) => (
                <span key={c.id} className="h-full rounded-full transition-colors duration-500" style={{ flexGrow: c.seconds, flexBasis: 0, background: i === index ? "rgb(255 255 255 / 0.34)" : "rgb(255 255 255 / 0.15)" }} />
              ))}
              <div ref={bar} className="absolute inset-y-0 left-0 rounded-full bg-[#ffb648]" style={{ width: 0 }} />
            </div>
            <input
              ref={slider}
              type="range"
              min={0}
              max={clock.total}
              step={0.01}
              defaultValue={0}
              aria-label="Place in the journey"
              aria-valuetext={`Part ${index + 1} of ${clock.chapters.length}: ${chapter.title}`}
              onChange={(e) => {
                setPlaying(false);
                stage.current?.seek(Number(e.target.value), calm);
              }}
              onKeyDown={(e) => {
                // One hundredth of a second is right for dragging, but not for a key.
                const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
                if (!by) return;
                e.preventDefault();
                if (calm) return goTo(index + by);
                setPlaying(false);
                stage.current?.seek(time.current + by);
              }}
              className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0"
            />
            <div ref={knob} aria-hidden className="pointer-events-none absolute size-4 -translate-x-1/2 rounded-full bg-white shadow-[0_0_18px_4px_#ffb648] ring-[#ffb648] peer-focus-visible:ring-4" />
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={!off}
            onClick={switchKitchen}
            className="ml-auto flex h-11 shrink-0 items-center gap-2.5 rounded-full border border-white/20 bg-[#0d1628]/80 pl-4 pr-2 text-[14.5px] font-medium text-zinc-100 transition-colors hover:border-white/45"
          >
            Kitchen power
            <span aria-hidden className="relative h-6 w-10 rounded-full transition-colors duration-300" style={{ background: off ? "#46536f" : "#fb923c" }}>
              <span className="absolute top-1 size-4 rounded-full bg-white transition-[left] duration-300" style={{ left: off ? 4 : 20 }} />
            </span>
          </button>
        </div>
      </main>
    </div>
  );
}
