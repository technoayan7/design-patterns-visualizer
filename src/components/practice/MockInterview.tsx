import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, Pause, Play, Shuffle } from "lucide-react";
import { getAnswers, keyOf } from "../../lib/answers";
import { PARTS, canMock, clock, getMock, nextPart, pause, resume, setMock, startMock, timeIn, totalTime, useMock, writeNote, type Mock } from "../../lib/mock";
import { drawUrl, lessonUrl, mockUrl } from "../../lib/site";
import { CATEGORY_META, ink } from "../../lib/theme";
import { loadLesson } from "../../patterns";
import { LESSONS, isPatternId, lessonInfo } from "../../patterns/catalog";
import type { LessonInfo, PatternDefinition, PatternId } from "../../patterns/types";
import { explained, rich } from "../inspector/rich";
import { PRIMARY, SECONDARY } from "../layout/buttons";
import { PracticePage } from "./PracticePage";
import { boxNames, isObjectDesign, partsFor, type MockPart } from "./mockParts";

const MINUTE = 60_000;
const isObjects = (l: LessonInfo) => l.category === "objectDesign";
const CASES = [
  { title: "Whole systems", lessons: LESSONS.filter((l) => canMock(l.id) && !isObjects(l)) },
  { title: "Objects and classes", lessons: LESSONS.filter((l) => canMock(l.id) && isObjects(l)) },
];
const CASE_IDS = CASES.flatMap((c) => c.lessons.map((l) => l.id));
const shortName = (name: string) => name.replace(/^Design (an? )?/, "");

/** Three questions for "Go deeper": the ones you haven't answered well yet come first. */
function pickQuestions(lesson: PatternDefinition): string[] {
  const answers = getAnswers();
  const streak = (q: string) => answers[keyOf(lesson.id, q)]?.streak ?? 0;
  return (lesson.interview?.followUps ?? [])
    .filter((q) => q.level !== "beginner")
    .map((q) => ({ q: q.q, order: streak(q.q) + Math.random() }))
    .toSorted((a, b) => a.order - b.order)
    .slice(0, 3)
    .map((x) => x.q);
}

/** Pick a question, then start the clock. */
function Setup() {
  const [picked, setPicked] = useState<PatternId | null>(() => {
    const wanted = new URLSearchParams(window.location.search).get("lesson");
    return isPatternId(wanted) && canMock(wanted) ? wanted : null;
  });
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  if (error) throw error; // shows the error page

  const start = (id: PatternId) => {
    setStarting(true);
    loadLesson(id).then((lesson) => setMock(startMock(id, pickQuestions(lesson), Date.now())), setError);
  };

  return (
    <div className="mt-8">
      {CASES.map(({ title, lessons }) => (
        <fieldset key={title} className="mb-6">
          <legend className="mb-2.5 text-[14px] font-medium text-zinc-400">{title}</legend>
          <div className="flex flex-wrap gap-2.5">
            {lessons.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={picked === l.id}
                onClick={() => {
                  setPicked(l.id);
                  window.history.replaceState(null, "", mockUrl(l.id));
                }}
                className={`rounded-xl border px-3.5 py-2.5 text-[15px] transition-colors ${picked === l.id ? "border-zinc-200 bg-zinc-800 font-semibold text-zinc-50" : "border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"}`}
              >
                {shortName(l.name)}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
      <p className="mb-6 max-w-[62ch] text-[15.5px] leading-relaxed text-zinc-400">
        Take paper and a pen, or a whiteboard. Speak out loud, as if somebody were listening. You see how the lesson does it only at the end.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={!picked || starting} onClick={() => picked && start(picked)} className={PRIMARY}>
          <Play size={16} aria-hidden /> Start the 45 minutes
        </button>
        <button type="button" disabled={starting} onClick={() => start(CASE_IDS[Math.floor(Math.random() * CASE_IDS.length)])} className={SECONDARY}>
          <Shuffle size={16} aria-hidden /> Surprise me
        </button>
      </div>
    </div>
  );
}

/** The six parts as one bar. Each piece is as wide as its minutes, and fills up as time passes. */
function PartsBar({ mock, parts, now }: { mock: Mock; parts: MockPart[]; now: number }) {
  return (
    <ol className="flex gap-1.5" aria-label="Parts of the interview">
      {parts.map((p, i) => (
        <li key={p.title} className="min-w-0" style={{ flexGrow: p.minutes, flexBasis: 0 }} aria-current={i === mock.part ? "step" : undefined}>
          <span className="block h-2 overflow-hidden rounded-full bg-zinc-800">
            <span className="block h-full rounded-full" style={{ background: p.color, width: `${i < mock.part ? 100 : Math.min(100, (timeIn(mock, i, now) / (p.minutes * MINUTE)) * 100)}%` }} />
          </span>
          <span className={`mt-1.5 block truncate text-[13px] max-sm:sr-only ${i === mock.part ? "font-semibold text-zinc-100" : "text-zinc-400"}`}>{p.title}</span>
        </li>
      ))}
    </ol>
  );
}

function Running({ mock, lesson }: { mock: Mock; lesson: PatternDefinition }) {
  const [now, setNow] = useState(Date.now);
  const parts = partsFor(lesson);
  const part = parts[mock.part];
  const left = part.minutes * MINUTE - timeIn(mock, mock.part, now);
  const paused = mock.since === null;
  const title = useRef<HTMLHeadingElement>(null);
  const Icon = part.icon;

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [paused]);

  // Closing or leaving the page stops the clock; the notes are saved already.
  useEffect(() => {
    const stop = () => {
      const m = getMock();
      if (m && m.since !== null) setMock(pause(m, Date.now()));
    };
    window.addEventListener("pagehide", stop);
    return () => window.removeEventListener("pagehide", stop);
  }, []);

  const change = (make: (mock: Mock, now: number) => Mock) => {
    const at = Date.now();
    setNow(at);
    setMock(make(mock, at));
  };

  return (
    <div className="mt-8">
      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <p className="mr-auto text-[17px] font-semibold text-zinc-100">{lesson.name}</p>
        <p className="text-[15px] text-zinc-400">
          <span className="font-mono text-[17px] tabular-nums text-zinc-100">{clock(45 * MINUTE - totalTime(mock, now))}</span> of 45:00 left
        </p>
        <button type="button" onClick={() => change(paused ? resume : pause)} className={SECONDARY}>
          {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />} {paused ? "Continue" : "Pause"}
        </button>
      </div>
      <PartsBar mock={mock} parts={parts} now={now} />

      <section className="mt-6 rounded-3xl border border-zinc-700 bg-zinc-900 p-5 sm:p-8" aria-labelledby="part-title">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl border-2 max-sm:hidden" style={{ borderColor: part.color, color: ink(part.color) }}>
            <Icon size={20} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="part-title" ref={title} tabIndex={-1} className="text-[25px] font-semibold tracking-tight text-zinc-50 outline-none">
              {part.title}
            </h2>
            <p className="mt-1 text-[15.5px] leading-relaxed text-zinc-400">{part.text}</p>
          </div>
          <p className="shrink-0 text-right">
            <span role="timer" className="block font-mono text-[25px] font-semibold tabular-nums" style={{ color: left < 0 ? ink("#f59e0b") : "var(--color-zinc-50)" }}>
              {clock(left)}
            </span>
            <span className="text-[13px] text-zinc-400">{left < 0 ? "over time" : paused ? "paused" : "left here"}</span>
          </p>
        </div>

        <ul className="mt-6 space-y-2.5 text-[16px] leading-relaxed text-zinc-200">
          {part.todo.map((t) => (
            <li key={t} className="flex gap-3">
              <span className="mt-[10px] size-1.5 shrink-0 rounded-full" style={{ background: part.color }} aria-hidden />
              {t}
            </li>
          ))}
        </ul>
        {part.title === "Go deeper" && (
          <ol className="mt-3 list-inside list-decimal space-y-2.5 text-[16px] leading-relaxed text-zinc-200 sm:pl-5">
            {mock.questions.map((q) => (
              <li key={q}>{rich(q, part.color)}</li>
            ))}
          </ol>
        )}

        <label className="mt-7 block">
          <span className="mb-1.5 block text-[14px] font-medium text-zinc-400">Your notes</span>
          <textarea
            key={mock.part}
            defaultValue={mock.notes[mock.part]}
            onChange={(e) => {
              const m = getMock();
              if (m) setMock(writeNote(m, e.target.value));
            }}
            rows={4}
            placeholder="A few words are enough. You compare them at the end."
            className="w-full resize-y rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-[16px] leading-relaxed text-zinc-100 placeholder:text-zinc-500"
          />
        </label>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <button
            type="button"
            onClick={() => {
              change(nextPart);
              title.current?.focus();
            }}
            className={PRIMARY}
          >
            {mock.part < PARTS - 1 ? (
              <>
                Next: {parts[mock.part + 1].title} <ArrowRight size={16} aria-hidden />
              </>
            ) : (
              <>
                <Check size={16} aria-hidden /> Finish and compare
              </>
            )}
          </button>
          <p className="text-[14.5px] text-zinc-400" aria-live="polite">
            {left < 0 && !paused && "Time is up for this part. Finish your sentence and move on."}
          </p>
        </div>
      </section>
      <button
        type="button"
        onClick={() => window.confirm("Stop this interview? Your notes will be lost.") && setMock(null)}
        className="mt-5 text-[14.5px] text-zinc-400 underline underline-offset-4 hover:text-zinc-100"
      >
        Stop this interview
      </button>
    </div>
  );
}

/** What the lesson says about each part, in the order of the parts. */
function model(lesson: PatternDefinition, questions: string[], accent: string): ReactNode[] {
  const { interview } = lesson;
  const list = (items: string[]) => (
    <ul className="space-y-1.5">
      {items.map((t) => (
        <li key={t}>{explained(t, accent)}</li>
      ))}
    </ul>
  );
  const names = boxNames(lesson).join(", ");
  return [
    <p key="ask">{explained(lesson.intent, accent)}</p>,
    interview?.numbers ? list(interview.numbers) : <p key="names">{names}</p>,
    <p key="draw">
      {isObjectDesign(lesson) ? "Compare it with the finished diagram. " : `${names}. `}
      <a href={drawUrl(lesson.id)} className="font-medium text-zinc-100 underline underline-offset-4">
        Draw it here
      </a>{" "}
      and we compare it for you.
    </p>,
    <dl key="deeper" className="space-y-4">
      {interview?.followUps
        .filter((q) => questions.includes(q.q))
        .map((q) => (
          <div key={q.q}>
            <dt className="font-semibold text-zinc-100">{rich(q.q, accent)}</dt>
            <dd className="mt-1">{explained(q.a, accent)}</dd>
          </div>
        ))}
    </dl>,
    list(interview?.tradeoffs ?? []),
    <p key="pitch">{explained(interview?.pitch ?? "", accent)}</p>,
  ];
}

function Finished({ mock, lesson }: { mock: Mock; lesson: PatternDefinition }) {
  const title = useRef<HTMLHeadingElement>(null);
  const accent = CATEGORY_META[lesson.category].color;
  const says = model(lesson, mock.questions, accent);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="mt-8">
      <h2 ref={title} tabIndex={-1} className="text-[25px] font-semibold tracking-tight text-zinc-50 outline-none">
        Done: {lesson.name}
      </h2>
      <p className="mt-1.5 max-w-[62ch] text-[16px] leading-relaxed text-zinc-400">
        You took {clock(totalTime(mock, 0))} minutes. Compare your notes with the lesson. There is more than one good answer.
      </p>
      <ol className="mt-7 space-y-5">
        {partsFor(lesson).map((p, i) => {
          const over = mock.spent[i] - p.minutes * MINUTE;
          return (
            <li key={p.title} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 sm:p-6">
              <h3 className="flex flex-wrap items-baseline gap-x-3 text-[18px] font-semibold text-zinc-50">
                <span className="size-2.5 self-center rounded-full" style={{ background: p.color }} aria-hidden />
                {p.title}
                <span className="text-[14px] font-normal text-zinc-400">
                  {clock(mock.spent[i])} of {p.minutes}:00{over > MINUTE ? ", too long" : ""}
                </span>
              </h3>
              <div className="mt-4 grid gap-5 text-[15.5px] leading-relaxed text-zinc-300 md:grid-cols-2 md:gap-8">
                <div>
                  <p className="mb-1.5 text-[14px] font-medium text-zinc-400">Your notes</p>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{mock.notes[i].trim() || "Nothing written down."}</p>
                </div>
                <div>
                  <p className="mb-1.5 text-[14px] font-medium text-zinc-400">In the lesson</p>
                  {says[i]}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-7 flex flex-wrap gap-3">
        <a href={lessonUrl(lesson.id)} className={PRIMARY}>
          Play the lesson <ArrowRight size={16} aria-hidden />
        </a>
        <button type="button" onClick={() => setMock(null)} className={SECONDARY}>
          Do another one
        </button>
      </div>
    </div>
  );
}

/** Loads the lesson of a running or finished interview. */
function Session({ mock }: { mock: Mock }) {
  const [lesson, setLesson] = useState<PatternDefinition | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    loadLesson(mock.lesson).then(setLesson, setError);
  }, [mock.lesson]);
  if (error) throw error; // shows the error page
  if (!lesson) return <p className="mt-8 min-h-[320px] text-zinc-400">{lessonInfo(mock.lesson).name}</p>;
  return mock.part < PARTS ? <Running mock={mock} lesson={lesson} /> : <Finished mock={mock} lesson={lesson} />;
}

export default function MockInterview() {
  const mock = useMock();
  return (
    <PracticePage way="mock" title="Mock interview" intro="One design question, 45 minutes, six parts. The clock tells you when to move on.">
      {mock ? <Session key={mock.lesson} mock={mock} /> : <Setup />}
    </PracticePage>
  );
}
