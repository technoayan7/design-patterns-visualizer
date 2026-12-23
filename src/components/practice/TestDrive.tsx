import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, Pencil, SkipForward, X, Zap } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { pairOf, type Box, type Design, type Placed } from "../../lib/draw";
import { mockUrl } from "../../lib/site";
import { TONE_COLOR, ink } from "../../lib/theme";
import { beatsOf, routeOf, runBeat, type BeatResult } from "../../lib/testRun";
import { CHALLENGES, type Challenge } from "../../patterns/challenges";
import type { PatternDefinition } from "../../patterns/types";
import { PRIMARY, SECONDARY } from "../layout/buttons";
import { Canvas, boxNode, lineEdge, type Tone } from "./DrawCanvas";

const HOP_MS = 700;
const REST_MS = 500;
/** A message that can't get through stays on screen longer, so you can read why. */
const STOP_MS = 1600;

const Mark = ({ good }: { good: boolean }) => {
  const Icon = good ? Check : X;
  return (
    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-zinc-950" style={{ background: good ? TONE_COLOR.success : TONE_COLOR.danger }}>
      <Icon size={13} strokeWidth={3.5} aria-label={good ? "Works" : "Fails"} />
    </span>
  );
};

/** A heading that takes the focus when it appears, so everyone knows what's new. */
function Title({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <h2 ref={ref} tabIndex={-1} className="scroll-mb-40 scroll-mt-[340px] text-balance text-[21px] font-semibold leading-snug tracking-tight text-zinc-50 outline-none sm:scroll-mt-[450px] lg:scroll-mt-10">
      {children}
    </h2>
  );
}

function shuffled<T>(items: readonly T[]): T[] {
  return items
    .map((item) => ({ item, at: Math.random() }))
    .toSorted((a, b) => a.at - b.at)
    .map((x) => x.item);
}

interface Props {
  lesson: PatternDefinition;
  design: Design;
  placed: readonly Placed[];
  pairs: readonly string[];
  boxes: ReadonlyMap<string, Box>;
  onFix: () => void;
  onCompare: () => void;
}

/** Runs a drawing step by step, then breaks it and asks what happens next. */
export function TestDrive({ lesson, design, placed, pairs, boxes, onFix, onCompare }: Props) {
  const reduceMotion = useReducedMotion();
  const name = (id: string) => boxes.get(id)?.title ?? id;
  const drawing = useMemo(() => ({ boxes: placed.map((p) => p.id), pairs }), [placed, pairs]);
  const isExtra = useMemo(() => {
    const known = new Set(design.boxes.map((b) => b.id));
    return (id: string) => !known.has(id);
  }, [design]);
  const results = useMemo(() => beatsOf(lesson, design).map((beat) => runBeat(drawing, beat, isExtra)), [lesson, design, drawing, isExtra]);
  const challenges = CHALLENGES[lesson.id] ?? [];

  /** The test drive: which step runs, and how many of its lines the message has travelled. */
  const [run, setRun] = useState({ beat: 0, hop: 0 });
  const running = run.beat < results.length;
  const now: BeatResult | undefined = results[run.beat];
  const stopped = !!now?.stop && run.hop >= now.way.length;
  useEffect(() => {
    if (!now) return;
    const more = run.hop < now.way.length;
    const wait = more ? HOP_MS : now.stop ? STOP_MS : REST_MS;
    const timer = window.setTimeout(() => setRun(more ? { beat: run.beat, hop: run.hop + 1 } : { beat: run.beat + 1, hop: 0 }), wait);
    return () => window.clearTimeout(timer);
  }, [run, now]);

  /** The bad days: `at` is null before the first one, and past the end when all are done. */
  const [at, setAt] = useState<number | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [answers] = useState(() => challenges.map((c) => shuffled(c.answers)));
  const challenge: Challenge | undefined = at === null ? undefined : challenges[at];
  const pick = at === null ? undefined : picks[at];
  const survives = (c: Challenge) => c.needs.every(([from, to]) => routeOf(drawing, { from, to }, isExtra));

  const hop = running && run.hop < (now?.way.length ?? 0) ? now?.way[run.hop] : undefined;
  const toneOf = (id: string): Tone => {
    if (challenge) return id === challenge.at && !(pick && survives(challenge)) ? "hurt" : pick && survives(challenge) && challenge.needs.flat().includes(id) ? "right" : "plain";
    if (stopped && (id === now?.stop?.from || id === now?.stop?.to)) return "hurt";
    return hop && (id === hop.from || id === hop.to) ? "right" : "plain";
  };
  const nodes = placed.map((spot) => boxNode(spot, boxes.get(spot.id)!, toneOf(spot.id)));
  const saving = new Set(challenge && pick && survives(challenge) ? challenge.needs.map(([a, b]) => pairOf(a, b)) : []);
  const edges = pairs.map((p) => {
    const [source, target] = p.split(" ~ ");
    const live = !!hop && pairOf(hop.from, hop.to) === p;
    const light = live && !reduceMotion ? { key: `${run.beat}-${run.hop}`, back: hop.from !== source } : undefined;
    return lineEdge(p, source, target, placed, { tone: live || saving.has(p) ? "right" : "plain", light });
  });

  const works = results.filter((r) => !r.stop).length;
  const restart = () => {
    setRun({ beat: 0, hop: 0 });
    setAt(null);
    setPicks([]);
  };
  const buttons = (
    <>
      <button type="button" onClick={onFix} className={SECONDARY}>
        <Pencil size={16} aria-hidden /> Change my drawing
      </button>
      <button type="button" onClick={onCompare} className={SECONDARY}>
        Compare with the lesson
      </button>
    </>
  );

  let panel: ReactNode;
  if (challenge && at !== null) {
    const right = pick === challenge.answers[0];
    const safe = survives(challenge);
    panel = (
      <div key={at}>
        <p className="mb-1 flex items-center gap-1.5 text-[14px] font-medium" style={{ color: ink(TONE_COLOR.danger) }}>
          <Zap size={15} aria-hidden /> Bad day {at + 1} of {challenges.length}
        </p>
        <Title>{challenge.event}</Title>
        <p className="mt-2 text-[15px] leading-relaxed text-zinc-400">What happens now, if the design is good? Say it out loud first, then pick.</p>
        <ul className="mt-4 space-y-2">
          {answers[at].map((a) => {
            const isRight = a === challenge.answers[0];
            const color = pick && (isRight ? TONE_COLOR.success : a === pick ? TONE_COLOR.danger : undefined);
            return (
              <li key={a}>
                <button
                  type="button"
                  disabled={!!pick}
                  onClick={() => setPicks((p) => [...p, a])}
                  className={`flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[15px] leading-snug transition-colors ${color ? "text-zinc-50" : pick ? "border-zinc-800 text-zinc-500" : "border-zinc-700 text-zinc-100 hover:border-zinc-400"}`}
                  style={{ borderColor: color }}
                >
                  <span className="flex-1">{a}</span>
                  {color && <Mark good={isRight} />}
                </button>
              </li>
            );
          })}
        </ul>
        {pick && (
          <div aria-live="polite">
            <p className="mt-4 text-[15px] leading-relaxed text-zinc-300">
              <span className="font-semibold text-zinc-50">{right ? "Yes." : "Not quite."}</span> {challenge.why}
            </p>
            <div className="mt-4 flex gap-2.5 rounded-xl border px-3.5 py-3" style={{ borderColor: safe ? TONE_COLOR.success : TONE_COLOR.danger }}>
              <Mark good={safe} />
              <p className="text-[15px] leading-relaxed text-zinc-300">
                <span className="block font-semibold text-zinc-50">{safe ? "Your design survives" : "Your design breaks"}</span>
                {safe ? challenge.safe : challenge.broken}
              </p>
            </div>
            <button type="button" onClick={() => setAt(at + 1)} className={`${PRIMARY} mt-4`}>
              {at + 1 < challenges.length ? "Next bad day" : "See how you did"} <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        )}
      </div>
    );
  } else if (at !== null) {
    const survived = challenges.filter(survives).length;
    const known = challenges.filter((c, i) => picks[i] === c.answers[0]).length;
    const perfect = survived === challenges.length && works === results.length;
    panel = (
      <div key="end">
        <Title>
          Your design survived {survived} of {challenges.length} bad days
        </Title>
        <p className="mt-2 text-[15px] leading-relaxed text-zinc-300">
          You knew {known} of {challenges.length} answers. {perfect ? "This design is ready for an interview. Now explain it out loud, with a clock." : "Add what's missing, and run it again."}
        </p>
        <ul className="mt-4 space-y-2.5">
          {challenges.map((c) => (
            <li key={c.event} className="flex gap-2.5 text-[15px] leading-snug">
              <Mark good={survives(c)} />
              <span className="text-zinc-200">
                {c.event}
                {!survives(c) && <span className="mt-0.5 block text-zinc-400">{c.broken}</span>}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-2.5">
          {perfect && (
            <a href={mockUrl(lesson.id)} className={PRIMARY}>
              Mock interview <ArrowRight size={16} aria-hidden />
            </a>
          )}
          {buttons}
          <button type="button" onClick={restart} className={SECONDARY}>
            Run it again
          </button>
        </div>
      </div>
    );
  } else {
    panel = (
      <div key="run">
        <Title>{running ? "Your design is running" : works === results.length ? "Everything works" : `${works} of ${results.length} steps work`}</Title>
        <p className="mt-2 text-[15px] leading-relaxed text-zinc-400">
          {running
            ? "Watch the light. It needs a line to get from one box to the next."
            : works === results.length
              ? challenges.length > 0
                ? "On a good day. Now let's have a bad one, like a fire drill: you practise before it burns."
                : "Every message gets where it needs to go. Now compare it with the lesson."
              : "Some messages can't get where they need to go."}
        </p>
        <ol className="mt-4 space-y-2.5">
          {results.map((r, i) => {
            const { beat, stop } = r;
            const finished = i < run.beat || (i === run.beat && stopped);
            return (
              <li key={i} aria-current={i === run.beat ? "step" : undefined} className={`flex gap-2.5 text-[15px] leading-snug transition-opacity ${i > run.beat ? "opacity-45" : ""}`}>
                {finished ? <Mark good={!stop} /> : <span aria-hidden className={`mt-0.5 size-5 shrink-0 rounded-full border-2 ${i === run.beat ? "animate-pulse border-zinc-200" : "border-zinc-600"}`} />}
                <span className="text-zinc-200">
                  {beat.title}
                  {finished && stop && (
                    <span className="mt-0.5 block text-zinc-400">{stop.missing ? `It stops here: your drawing has no box “${name(stop.missing)}”.` : `It stops here: there's no line from “${name(stop.from)}” to “${name(stop.to)}”.`}</span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="mt-5 flex flex-wrap gap-2.5">
          {running ? (
            <button type="button" onClick={() => setRun({ beat: results.length, hop: 0 })} className={SECONDARY}>
              <SkipForward size={16} aria-hidden /> Skip to the result
            </button>
          ) : (
            <>
              {challenges.length > 0 && (
                <button type="button" onClick={() => setAt(0)} className={PRIMARY}>
                  <Zap size={16} aria-hidden /> Now break it
                </button>
              )}
              {buttons}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-[1fr_390px] lg:gap-7">
      <div className="max-lg:sticky max-lg:top-2 max-lg:z-10">
        <Canvas nodes={nodes} edges={edges} label="Your drawing, running" className="h-[290px] sm:h-[400px] lg:h-[600px]" />
      </div>
      <section aria-label="Test drive">{panel}</section>
    </div>
  );
}
