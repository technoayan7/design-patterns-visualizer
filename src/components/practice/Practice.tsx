import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Eye, RotateCcw, ThumbsUp } from "lucide-react";
import { forgetAnswers, getAnswers, keyOf, saveAnswer, useAnswers } from "../../lib/answers";
import { today } from "../../lib/day";
import { PATHS, getPath, isPathId, lessonsOf, type PathId } from "../../lib/paths";
import { answerCard, answersFor, drawCard, newDeck, type Card } from "../../lib/practice";
import { useProgress } from "../../lib/progress";
import { lessonUrl, practiceUrl } from "../../lib/site";
import { CATEGORY_META, LEVEL_META, ink } from "../../lib/theme";
import { loadLesson } from "../../patterns";
import { LEVELS, type Level, type PatternId } from "../../patterns/types";
import { explained, rich } from "../inspector/rich";
import { PRIMARY, SECONDARY } from "../layout/buttons";
import { PracticePage } from "./PracticePage";


const inDays = (days: number) => (days <= 1 ? "tomorrow" : `in ${days} days`);

/** What to say when the round is over. Most often, the rest is saved for a later day. */
function Finished({ lessons, level }: { lessons: PatternId[]; level: Level }) {
  const later = answersFor(useAnswers(), lessons, level).map(([, a]) => a.due - today());
  const next = Math.min(...later.filter((days) => days > 0));
  if (!Number.isFinite(next)) return <>Try the next level, or go through these once more.</>;
  const count = later.filter((days) => days === next).length;
  return (
    <>
      {count === 1 ? "One question comes" : `${count} questions come`} back {inDays(next)}. Try the next level, or go through all of them now.
    </>
  );
}

/** One round of questions. Remounted (new `key`) for another level or path. `all` ignores what was answered on other days. */
function Round({ lessons, level, all, onRestart }: { lessons: PatternId[]; level: Level; all: boolean; onRestart: () => void }) {
  const [deck] = useState(() => newDeck(lessons, level, all ? {} : getAnswers(), today()));
  /** `undefined` while the next question loads, `null` when there are none left. */
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [score, setScore] = useState({ answered: 0, knew: 0 });
  const [loadError, setLoadError] = useState<unknown>(null);
  const question = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let live = true;
    drawCard(deck, loadLesson).then(
      (next) => {
        if (!live) return;
        setCard(next);
        setOpen(false);
        if (score.answered > 0) question.current?.focus({ preventScroll: true });
      },
      (err: unknown) => live && setLoadError(err),
    );
    return () => {
      live = false;
    };
  }, [deck, score.answered]);
  if (loadError) throw loadError; // shows the error page

  const answer = (knewIt: boolean) => {
    if (!card) return;
    answerCard(deck, card, knewIt);
    saveAnswer(card.lesson.id, level, card.question.q, knewIt);
    setScore((s) => ({ answered: s.answered + 1, knew: s.knew + (knewIt ? 1 : 0) }));
  };

  if (card === undefined) return <div className="min-h-[320px]" />;

  const color = card ? CATEGORY_META[card.lesson.category].color : "#22c55e";
  return (
    <div className="min-h-[320px]">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={score.answered}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.2 }}
          className="rounded-3xl border border-zinc-700 bg-zinc-900 p-5 sm:p-8"
        >
          {card ? (
            <>
              <p className="flex items-center gap-2 text-[14px] text-zinc-400">
                <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />
                {card.lesson.name}
                {deck.due.includes(keyOf(card.lesson.id, card.question.q)) && <span className="rounded-full border border-zinc-700 px-2 py-0.5 text-[12.5px] text-zinc-300">From last time</span>}
              </p>
              <h2 ref={question} tabIndex={-1} className="mt-3 text-balance text-[22px] font-semibold leading-snug tracking-tight text-zinc-50 outline-none sm:text-[27px]">
                {rich(card.question.q, color)}
              </h2>
              {open ? (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
                  <p className="mt-5 max-w-[68ch] border-t border-zinc-800 pt-5 text-[16.5px] leading-relaxed text-zinc-300">{explained(card.question.a, color)}</p>
                  <a href={lessonUrl(card.lesson.id)} className="mt-4 inline-flex items-center gap-1.5 text-[14.5px] font-medium underline-offset-4 hover:underline" style={{ color: ink(color) }}>
                    Open the lesson <ArrowRight size={15} aria-hidden />
                  </a>
                  <div className="mt-7 flex flex-wrap gap-3">
                    <button type="button" onClick={() => answer(true)} className={PRIMARY}>
                      <ThumbsUp size={16} aria-hidden /> I knew it
                    </button>
                    <button type="button" onClick={() => answer(false)} className={SECONDARY}>
                      <RotateCcw size={16} aria-hidden /> Ask me again later
                    </button>
                  </div>
                </motion.div>
              ) : (
                <>
                  <p className="mt-4 text-[15.5px] text-zinc-400">Say your answer out loud first. One minute is enough.</p>
                  <button type="button" onClick={() => setOpen(true)} className={`${PRIMARY} mt-7`}>
                    <Eye size={17} aria-hidden /> Show the answer
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <h2 ref={question} tabIndex={-1} className="text-[24px] font-semibold tracking-tight text-zinc-50 outline-none">
                Nothing left for today
              </h2>
              <p className="mb-6 mt-2 text-[16px] text-zinc-400">
                <Finished lessons={lessons} level={level} />
              </p>
              <button type="button" onClick={onRestart} className={PRIMARY}>
                <RotateCcw size={16} aria-hidden /> Practise all of them
              </button>
            </>
          )}
        </motion.div>
      </AnimatePresence>
      <p className="mt-4 text-[14px] text-zinc-400" aria-live="polite">
        {score.answered > 0 && `${score.answered} answered, ${score.knew} you knew`}
      </p>
    </div>
  );
}

export default function Practice() {
  const { path: followed } = useProgress();
  const [start] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const wanted = params.get("path");
    const pathId: PathId = isPathId(wanted) ? wanted : (followed ?? "all");
    return { pathId, level: getPath(pathId).level };
  });
  const [pathId, setPathId] = useState(start.pathId);
  const [level, setLevel] = useState<Level>(start.level);
  const [round, setRound] = useState({ count: 0, all: false });
  const newRound = (all: boolean) => setRound((r) => ({ count: r.count + 1, all }));
  const lessons = lessonsOf(getPath(pathId));
  const saved = answersFor(useAnswers(), lessons, level);
  const due = saved.filter(([, a]) => a.due <= today()).length;
  const known = saved.filter(([, a]) => a.streak > 0).length;

  const choosePath = (id: PathId) => {
    setPathId(id);
    setLevel(getPath(id).level);
    newRound(false);
    window.history.replaceState(null, "", practiceUrl(id));
  };

  return (
    <PracticePage way="questions" title="Interview practice" intro="One question at a time. Answer it yourself, then compare. Missed ones come back tomorrow, the others after a week.">
      <div className="mb-6 mt-8 flex flex-wrap items-end gap-x-6 gap-y-4">
        <fieldset>
          <legend className="mb-1.5 text-[14px] font-medium text-zinc-400">Level</legend>
          <div className="flex rounded-xl border border-zinc-700 p-1">
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={level === l}
                onClick={() => {
                  setLevel(l);
                  newRound(false);
                }}
                className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[14px] font-medium transition-colors sm:px-3 ${level === l ? "bg-zinc-800 text-zinc-50" : "text-zinc-400 hover:text-zinc-100"}`}
              >
                <span className="size-2 rounded-full max-sm:hidden" style={{ background: LEVEL_META[l].color }} aria-hidden />
                {LEVEL_META[l].label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="min-w-0 max-sm:w-full">
          <span className="mb-1.5 block text-[14px] font-medium text-zinc-400">Questions from</span>
          <select
            value={pathId}
            onChange={(e) => choosePath(e.target.value as PathId)}
            className="h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-[15px] text-zinc-100"
          >
            {PATHS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({lessonsOf(p).length} lessons)
              </option>
            ))}
          </select>
        </label>
      </div>

      <Round key={round.count} lessons={lessons} level={level} all={round.all} onRestart={() => newRound(true)} />
      {saved.length > 0 && (
        <p className="mt-2 text-[14px] text-zinc-400">
          Saved for this level and path: {known} known, {due} to repeat today.
          <button
            type="button"
            onClick={() => {
              if (!window.confirm("Forget your answers for all levels and paths? You can't undo this.")) return;
              forgetAnswers();
              newRound(false);
            }}
            className="ml-4 underline underline-offset-4 hover:text-zinc-100"
          >
            Forget my answers
          </button>
        </p>
      )}
    </PracticePage>
  );
}
