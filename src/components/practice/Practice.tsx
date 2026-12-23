import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Eye, RotateCcw, ThumbsUp } from "lucide-react";
import { PATHS, getPath, isPathId, lessonsOf, type PathId } from "../../lib/paths";
import { answerCard, drawCard, newDeck, type Card } from "../../lib/practice";
import { useProgress } from "../../lib/progress";
import { SITE_NAME, lessonUrl, practiceUrl } from "../../lib/site";
import { CATEGORY_META, LEVEL_META, ink } from "../../lib/theme";
import { loadLesson } from "../../patterns";
import { LEVELS, type Level, type PatternId } from "../../patterns/types";
import { explained, rich } from "../inspector/rich";
import { SiteHeader } from "../layout/SiteHeader";

const PRIMARY = "inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-4 py-2.5 text-[15px] font-semibold text-zinc-950 transition-colors hover:bg-zinc-50";
const SECONDARY = "inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-4 py-2.5 text-[15px] font-medium text-zinc-100 transition-colors hover:border-zinc-500";

/** One round of questions. Remounted (new `key`) for another level or path. */
function Round({ lessons, level, onRestart }: { lessons: PatternId[]; level: Level; onRestart: () => void }) {
  const [deck] = useState(() => newDeck(lessons, level));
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
                That was every question here
              </h2>
              <p className="mb-6 mt-2 text-[16px] text-zinc-400">Try the next level, or go through these once more.</p>
              <button type="button" onClick={onRestart} className={PRIMARY}>
                <RotateCcw size={16} aria-hidden /> Start again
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
  const { path: saved } = useProgress();
  const [start] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const wanted = params.get("path");
    const pathId: PathId = isPathId(wanted) ? wanted : (saved ?? "all");
    return { pathId, level: getPath(pathId).level };
  });
  const [pathId, setPathId] = useState(start.pathId);
  const [level, setLevel] = useState<Level>(start.level);
  const [round, setRound] = useState(0);

  useEffect(() => {
    document.title = `Interview practice · ${SITE_NAME}`;
  }, []);

  const choosePath = (id: PathId) => {
    setPathId(id);
    setLevel(getPath(id).level);
    window.history.replaceState(null, "", practiceUrl(id));
  };

  return (
    <div className="min-h-full bg-[var(--canvas)] text-zinc-300">
      <SiteHeader view="practice" />
      <main className="mx-auto max-w-[860px] px-5 pb-20 pt-6 sm:px-8 sm:pt-10">
        <h1 className="text-balance text-[36px] font-semibold leading-[1.1] tracking-tight text-zinc-50 sm:text-[46px]">Interview practice</h1>
        <p className="mt-4 max-w-[58ch] text-[17px] leading-relaxed text-zinc-400">One question at a time. Answer it yourself, then compare.</p>

        <div className="mb-6 mt-8 flex flex-wrap items-end gap-x-6 gap-y-4">
          <fieldset>
            <legend className="mb-1.5 text-[14px] font-medium text-zinc-400">Level</legend>
            <div className="flex rounded-xl border border-zinc-700 p-1">
              {LEVELS.map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={level === l}
                  onClick={() => setLevel(l)}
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

        <Round key={`${pathId}:${level}:${round}`} lessons={lessonsOf(getPath(pathId))} level={level} onRestart={() => setRound((r) => r + 1)} />
      </main>
    </div>
  );
}
