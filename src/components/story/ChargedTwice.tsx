import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowRight, Box, Check, Eye, FastForward, RotateCcw, RotateCw, Square, ThumbsUp, X } from "lucide-react";
import { getAnswers, keyOf, saveAnswer } from "../../lib/answers";
import { today } from "../../lib/day";
import { VIEW_INFO } from "../../lib/pages";
import { setDone } from "../../lib/progress";
import { lessonUrl, mapUrl, practiceUrl } from "../../lib/site";
import { CATEGORY_META, TONE_COLOR, ink, withAlpha } from "../../lib/theme";
import { idempotency } from "../../patterns/idempotency";
import { CODE, FIXES, GOOD_ANSWER, GOOD_POINTS, GUESSES, LATER, PRICE, SUSPECTS, beatsOf, rupees, type Beat, type Choice, type Spot } from "../../story/chargedTwice";
import { explained } from "../inspector/rich";
import { PRIMARY, SECONDARY } from "../layout/buttons";
import { SiteHeader } from "../layout/SiteHeader";
import { FlatCity } from "./FlatCity";
import type { City, CityState, LabelId } from "./city";

type Phase = "guess" | "watch" | "find" | "fix" | "proof" | "explain" | "remember" | "end";

/** The five steps every story has, and the phases that belong to each. */
const STEPS: Array<{ name: string; phases: Phase[] }> = [
  { name: "Guess", phases: ["guess"] },
  { name: "Watch", phases: ["watch"] },
  { name: "Fix", phases: ["find", "fix", "proof"] },
  { name: "Explain", phases: ["explain"] },
  { name: "Remember", phases: ["remember", "end"] },
];
const TITLE: Record<Phase, string> = {
  guess: "Charged twice",
  watch: "Watch the messages",
  find: "Who could have stopped it?",
  fix: "Inside the payment service",
  proof: "Same story, with the check",
  explain: "Now you explain it",
  remember: "One question to keep",
  end: "You solved it",
};

/** How long one message stays, so there is time to read about it. */
const BEAT_MS = 2300;
const ACCENT = CATEGORY_META[idempotency.category].color;
const QUESTION = idempotency.interview!.followUps.find((f) => f.q === LATER.question)!;

/** Loads the 3D scene. `null` while it loads; `failed` when this browser can't draw it. */
function useCity(host: RefObject<HTMLDivElement | null>, labels: RefObject<Record<LabelId, HTMLElement | null>>, wanted: boolean, onPick: (spot: Spot) => void) {
  const [city, setCity] = useState<City | null>(null);
  const [failed, setFailed] = useState(false);
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });
  useEffect(() => {
    if (!wanted) return;
    let made: City | null = null;
    let left = false;
    import("./city")
      .then(({ createCity }) => {
        if (left || !host.current) return;
        made = createCity(host.current, labels.current, (spot) => pick.current(spot));
        setCity(made);
      })
      .catch(() => setFailed(true));
    return () => {
      left = true;
      made?.destroy();
      setCity(null);
    };
  }, [host, labels, wanted]);
  return { city, failed };
}

/** Plays the messages one after the other. `over` becomes true after the last one. */
function useRun(beats: Beat[] | null, city: City | null, ready: boolean) {
  const [run, setRun] = useState({ beats, at: 0, taken: 0, over: false });
  const skip = useRef(() => {});
  if (beats && run.beats !== beats) setRun({ beats, at: 0, taken: 0, over: false });

  useEffect(() => {
    if (!beats || !ready) return;
    let left = false;
    let fast = false;
    let wakeUp = () => {};
    const rest = () =>
      new Promise<void>((done) => {
        const timer = window.setTimeout(done, fast ? 0 : BEAT_MS);
        wakeUp = () => {
          window.clearTimeout(timer);
          done();
        };
      });
    skip.current = () => {
      fast = true;
      city?.hurry();
      wakeUp();
    };
    void (async () => {
      for (const [at, beat] of beats.entries()) {
        setRun((r) => ({ ...r, at }));
        const arrive = () => !left && setRun((r) => ({ ...r, taken: beat.taken }));
        if (!city) arrive();
        await Promise.all([city?.play(beat, arrive), rest()]);
        if (left) return;
      }
      city?.stop();
      setRun((r) => ({ ...r, over: true }));
    })();
    return () => {
      left = true;
      wakeUp();
      city?.stop();
    };
  }, [beats, city, ready]);

  return { ...run, skip: () => skip.current() };
}

/** Scrolls into view when it appears: on a phone, new text can be below the edge. */
function Reveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void ref.current?.scrollIntoView({ block: "nearest" }); // newer browsers return a promise, which an effect must not
  }, []);
  return (
    <div ref={ref} className="shrink-0 scroll-mb-5">
      {children}
    </div>
  );
}

function Reply({ good, children }: { good: boolean; children: ReactNode }) {
  const Icon = good ? Check : X;
  return (
    <p className="mt-4 flex gap-3 text-[15.5px] leading-relaxed text-zinc-200">
      <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full text-zinc-950" style={{ background: good ? TONE_COLOR.success : TONE_COLOR.warning }}>
        <Icon size={13} strokeWidth={3.5} aria-label={good ? "Right" : "Not this one"} />
      </span>
      <span>{children}</span>
    </p>
  );
}

/** Answers to pick from. Wrong ones explain themselves and can't be picked twice; the right one ends the question. */
function Choices<T extends string>({ choices, tried, onPick }: { choices: Choice<T>[]; tried: readonly string[]; onPick: (id: T) => void }) {
  const last = choices.find((c) => c.id === tried.at(-1));
  return (
    <>
      <ul className="mt-5 space-y-2.5">
        {choices.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => onPick(c.id)} disabled={!!last?.right || tried.includes(c.id)} className={`${SECONDARY} w-full justify-between text-left ${c === last && c.right ? "!opacity-100" : ""}`}>
              {c.label}
              {tried.includes(c.id) && (c.right ? <Check size={17} aria-hidden /> : <X size={17} aria-hidden />)}
            </button>
          </li>
        ))}
      </ul>
      <div aria-live="polite">
        {last && (
          <Reveal key={last.id}>
            <Reply good={!!last.right}>{last.reply}</Reply>
          </Reveal>
        )}
      </div>
    </>
  );
}

/** What happened so far, so nobody has to catch it while it moves. */
const Log = ({ beats, at }: { beats: Beat[]; at: number }) => (
  <ol aria-live="polite" aria-relevant="additions" className="mt-5 space-y-3">
    {beats.slice(0, at + 1).map((beat, i) => (
      <li key={i}>
        <Reveal>
          <span className={`flex gap-3 text-[15px] leading-relaxed ${i === at ? "text-zinc-50" : "text-zinc-400"}`}>
            <span aria-hidden className="w-4 shrink-0 text-right tabular-nums text-zinc-500">
              {i + 1}
            </span>
            {beat.text}
          </span>
        </Reveal>
      </li>
    ))}
  </ol>
);

const Code = () => (
  <pre className="scroll-thin mt-5 shrink-0 overflow-x-auto rounded-xl border border-zinc-700 bg-zinc-900 py-3 font-mono text-[12.5px] leading-[1.75] text-zinc-300">
    {CODE.map(({ line, added }) => (
      <span key={line} className="block w-fit min-w-full px-4" style={added ? { background: withAlpha(TONE_COLOR.success, 0.16), boxShadow: `inset 3px 0 ${TONE_COLOR.success}` } : undefined}>
        {line}
      </span>
    ))}
  </pre>
);

export default function ChargedTwice() {
  const reduceMotion = useReducedMotion();
  const [simple, setSimple] = useState(!!reduceMotion);
  const [phase, setPhase] = useState<Phase>("guess");
  const [tried, setTried] = useState<string[]>([]);
  const [guess, setGuess] = useState<Choice | null>(null);
  const [fixed, setFixed] = useState(false);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [comesBack, setComesBack] = useState(0);

  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<Record<LabelId, HTMLElement | null>>({ phone: null, service: null, bank: null, check: null, take: null });
  const { city, failed } = useCity(host, labels, !simple, (spot) => phase === "find" && suspect(spot));
  const flat = simple || failed;

  const running = phase === "watch" || phase === "proof";
  const beats = useMemo(() => (phase === "watch" || phase === "proof" ? beatsOf(phase === "proof") : null), [phase]);
  const run = useRun(beats, city, flat || !!city);
  const moving = running && !run.over;

  const go = (next: Phase) => {
    setPhase(next);
    setTried([]);
    setOpen(false);
  };
  const again = () => {
    setFixed(false);
    setText("");
    go("guess");
  };
  function suspect(spot: Spot) {
    if (!tried.includes(spot) && !tried.includes("service")) setTried([...tried, spot]);
  }
  const remember = (knewIt: boolean) => {
    saveAnswer(LATER.lesson, LATER.level, LATER.question, knewIt);
    setDone(LATER.lesson, true);
    setComesBack(getAnswers()[keyOf(LATER.lesson, LATER.question)].due - today());
    go("end");
  };

  const solved = phase === "explain" || phase === "remember" || phase === "end" || (phase === "proof" && run.over);
  const taken = phase === "guess" ? 0 : run.taken;
  const state = useMemo<CityState>(
    () => ({ taken, open: phase === "fix", fixed, mood: solved ? "bright" : taken > PRICE ? "alarm" : "calm" }),
    [taken, phase, fixed, solved],
  );
  useEffect(() => city?.set(state), [city, state]);

  useEffect(() => {
    document.title = VIEW_INFO.chargedTwice.title;
  }, []);
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(phase);
  useEffect(() => {
    if (shown.current === phase) return;
    shown.current = phase;
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("section")?.scrollTo({ top: 0 });
  }, [phase]);

  const label = (id: LabelId, name: string, more: string, bad = false) => (
    <div
      ref={(el) => {
        labels.current[id] = el;
      }}
      data-label={id}
      className={`pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-lg border bg-[#121c33]/95 px-2.5 py-1 text-center text-[13px] font-semibold leading-snug text-[#e8f0ff] transition-opacity duration-300 ${bad ? "border-[#ff5d73]" : "border-[#33507f]"} ${city && (id === "check" || id === "take") === state.open ? "" : "opacity-0"}`}
    >
      {name}
      <span className="block text-[12.5px] font-normal text-[#a9bbdd]">{more}</span>
    </div>
  );
  const stepNow = STEPS.findIndex((s) => s.phases.includes(phase));
  const foundIt = tried.includes("service");

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--canvas)] text-zinc-300">
      <SiteHeader full />
      <main className="flex min-h-0 flex-1 flex-col border-t border-zinc-800 lg:flex-row sideways:flex-row">
        <div className="relative min-h-0 flex-[10] overflow-hidden bg-[#0a1020] lg:flex-1">
          {flat ? (
            <FlatCity state={state} beat={moving ? beats?.[run.at] : undefined} />
          ) : (
            <div ref={host} className="absolute inset-0" data-city={city ? "ready" : "loading"}>
              {label("phone", "Asha's phone", rupees(PRICE))}
              {label("service", "Payment service", fixed ? "remembers payments" : "takes payments")}
              {label("bank", "Bank", `took ${rupees(taken)}`, state.mood === "alarm")}
              {label("check", "Seen before?", fixed ? "checks the number" : "missing", !fixed)}
              {label("take", "Take the money", "asks the bank")}
            </div>
          )}
          <div className="absolute bottom-3 right-3 flex gap-2 sm:bottom-4 sm:right-4">
            {city &&
              ([["Turn left", -0.35, RotateCw], ["Turn right", 0.35, RotateCcw]] as const).map(([name, by, Icon]) => (
                <button key={name} type="button" aria-label={name} onClick={() => city.turn(by)} className="grid size-10 place-items-center rounded-lg border border-[#33507f] bg-[#121c33]/90 text-[#e8f0ff] hover:border-[#4cc9f0]">
                  <Icon size={17} aria-hidden />
                </button>
              ))}
            {!moving && !failed && (
              <button type="button" aria-label={simple ? "3D view" : "Simple view"} onClick={() => setSimple(!simple)} className="flex h-10 items-center gap-2 rounded-lg border border-[#33507f] bg-[#121c33]/90 px-3 text-[13.5px] font-medium text-[#e8f0ff] hover:border-[#4cc9f0]">
                {simple ? <Box size={16} aria-hidden /> : <Square size={16} aria-hidden />}
                {simple ? "3D" : "Simple view"}
              </button>
            )}
          </div>
        </div>

        <section aria-label="The story" className="scroll-thin flex min-h-0 flex-[11] flex-col overflow-y-auto border-t border-zinc-800 px-5 py-5 sm:px-7 sideways:border-l sideways:border-t-0 lg:w-[420px] lg:flex-none lg:border-l lg:border-t-0 lg:py-7">
          <ol aria-label="Steps" className="mb-5 flex gap-1.5">
            {STEPS.map((s, i) => (
              <li key={s.name} aria-current={i === stepNow ? "step" : undefined} className={`flex-1 border-t-[3px] pt-1.5 text-[12.5px] ${i === stepNow ? "font-semibold text-zinc-50" : "text-zinc-400"}`} style={{ borderColor: i <= stepNow ? ACCENT : "var(--color-zinc-700)" }}>
                {s.name}
              </li>
            ))}
          </ol>
          <h1 ref={heading} tabIndex={-1} className="text-balance text-[22px] font-semibold leading-tight tracking-tight text-zinc-50 outline-none lg:text-[27px]">
            {TITLE[phase]}
          </h1>

          {phase === "guess" && (
            <>
              <p className="mt-3 text-[15.5px] leading-relaxed text-zinc-300">
                Asha buys shoes for {rupees(PRICE)} and taps Pay <strong className="font-semibold text-zinc-100">once</strong>. The answer gets lost on the way back, so the phone asks again by itself.
              </p>
              <p className="mt-3 text-[15.5px] font-medium text-zinc-100">How much money does the bank take?</p>
              <Choices
                choices={GUESSES}
                tried={[]}
                onPick={(id) => {
                  setGuess(GUESSES.find((g) => g.id === id)!);
                  go("watch");
                }}
              />
            </>
          )}

          {running && beats && (
            <>
              <Log beats={beats} at={run.at} />
              {moving ? (
                <button type="button" onClick={run.skip} className={`${SECONDARY} mt-6 self-start`}>
                  <FastForward size={16} aria-hidden /> Skip to the end
                </button>
              ) : (
                <div aria-live="polite">
                  <Reveal>
                    {phase === "watch" ? <Reply good={!!guess?.right}>{guess?.reply}</Reply> : <Reply good>Asha pays {rupees(PRICE)}, once. The phone can ask as often as it wants.</Reply>}
                    <button type="button" onClick={() => go(phase === "watch" ? "find" : "explain")} className={`${PRIMARY} mt-6`}>
                      {phase === "watch" ? "Find the problem" : "Explain it yourself"} <ArrowRight size={17} aria-hidden />
                    </button>
                  </Reveal>
                </div>
              )}
            </>
          )}

          {phase === "find" && (
            <>
              <p className="mt-3 text-[15.5px] leading-relaxed text-zinc-300">Asha tapped once, but paid two times. Where should someone have noticed? {flat ? "Pick one." : "Pick it here, or tap it in the picture."}</p>
              <Choices choices={SUSPECTS} tried={tried} onPick={suspect} />
              {foundIt && (
                <Reveal>
                  <button type="button" onClick={() => go("fix")} className={`${PRIMARY} mt-6`}>
                    Look inside <ArrowRight size={17} aria-hidden />
                  </button>
                </Reveal>
              )}
            </>
          )}

          {phase === "fix" && (
            <>
              <p className="mt-3 text-[15.5px] leading-relaxed text-zinc-300">It only knows how to take money. Nobody asks: have I seen this payment before? It's like a cloakroom that never looks at your ticket. What would you change?</p>
              <Choices
                choices={FIXES}
                tried={tried}
                onPick={(id) => {
                  setTried([...tried, id]);
                  if (FIXES.find((f) => f.id === id)?.right) setFixed(true);
                }}
              />
              {fixed && (
                <Reveal>
                  <Code />
                  <button type="button" onClick={() => go("proof")} className={`${PRIMARY} mt-6`}>
                    Try it again <ArrowRight size={17} aria-hidden />
                  </button>
                </Reveal>
              )}
            </>
          )}

          {phase === "explain" && (
            <>
              <label htmlFor="answer" className="mt-3 text-[15.5px] leading-relaxed text-zinc-300">
                An interviewer asks: <strong className="font-semibold text-zinc-100">“How do you make sure nobody pays twice?”</strong> Say it out loud, or write it down.
              </label>
              <textarea id="answer" value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder="In your own words" className="mt-4 w-full shrink-0 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-3 text-[15px] leading-relaxed text-zinc-100 placeholder:text-zinc-500" />
              {open ? (
                <div aria-live="polite">
                  <h2 className="mt-5 text-[15px] font-semibold text-zinc-100">A good answer</h2>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-zinc-300">{explained(GOOD_ANSWER, ACCENT)}</p>
                  <h2 className="mt-5 text-[15px] font-semibold text-zinc-100">Did you say these three things?</h2>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[15px] text-zinc-300">
                    {GOOD_POINTS.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                  <button type="button" onClick={() => go("remember")} className={`${PRIMARY} mt-6`}>
                    One last question <ArrowRight size={17} aria-hidden />
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setOpen(true)} className={`${PRIMARY} mt-5 self-start`}>
                  <Eye size={17} aria-hidden /> Compare with a good answer
                </button>
              )}
            </>
          )}

          {phase === "remember" && (
            <>
              <p className="mt-3 text-[17px] font-medium leading-relaxed text-zinc-100">{QUESTION.q}</p>
              {open ? (
                <div aria-live="polite">
                  <p className="mt-3 text-[15px] leading-relaxed text-zinc-300">{explained(QUESTION.a, ACCENT)}</p>
                  <div className="mt-6 flex flex-wrap gap-2.5">
                    <button type="button" onClick={() => remember(true)} className={PRIMARY}>
                      <ThumbsUp size={16} aria-hidden /> I knew it
                    </button>
                    <button type="button" onClick={() => remember(false)} className={SECONDARY}>
                      <RotateCcw size={16} aria-hidden /> Ask me again later
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setOpen(true)} className={`${PRIMARY} mt-5 self-start`}>
                  <Eye size={17} aria-hidden /> Show the answer
                </button>
              )}
            </>
          )}

          {phase === "end" && (
            <>
              <p className="mt-3 text-[15.5px] leading-relaxed text-zinc-300">You found the problem, fixed it and explained it. The light for Idempotency Keys is now on in your map.</p>
              <p className="mt-3 text-[15.5px] leading-relaxed text-zinc-300">
                The question comes back in{" "}
                <a href={practiceUrl()} className="text-zinc-100 underline underline-offset-4 hover:text-zinc-50">
                  Practice
                </a>{" "}
                {comesBack <= 1 ? "tomorrow" : `in ${comesBack} days`}.
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <a href={mapUrl(LATER.lesson)} className={PRIMARY}>
                  See it on the map <ArrowRight size={17} aria-hidden />
                </a>
                <button type="button" onClick={again} className={SECONDARY}>
                  <RotateCcw size={16} aria-hidden /> Play again
                </button>
              </div>
              <a href={lessonUrl(LATER.lesson)} className="mt-5 inline-flex items-center gap-1.5 self-start text-[14.5px] font-medium underline-offset-4 hover:underline" style={{ color: ink(ACCENT) }}>
                Go deeper: the full lesson, with code <ArrowRight size={15} aria-hidden />
              </a>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
