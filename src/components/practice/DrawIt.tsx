import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Eraser, Play, Plus, Shuffle, Trash2 } from "lucide-react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { DRAWABLE, arrange, canDraw, compare, designOf, extraBoxes, freeSpot, pairOf, type Box, type Design, type Placed, type Result } from "../../lib/draw";
import { drawUrl, lessonUrl } from "../../lib/site";
import { CATEGORY_META } from "../../lib/theme";
import { loadLesson } from "../../patterns";
import { CATEGORIES, lessonInfo } from "../../patterns/catalog";
import type { PatternDefinition, PatternId } from "../../patterns/types";
import { ICONS } from "../flow/icons";
import { rich } from "../inspector/rich";
import { PRIMARY, SECONDARY } from "../layout/buttons";
import { Canvas, LINE_COLOR, boxNode, lineEdge, type LineEdge, type Tone } from "./DrawCanvas";
import { PracticePage } from "./PracticePage";
import { TestDrive } from "./TestDrive";

function Report({ design, result, names }: { design: Design; result: Result; names: Map<string, string> }) {
  const name = (id: string) => names.get(id) ?? id;
  const perfect = !result.missingBoxes.length && !result.missingLines.length && !result.extraBoxes.length && !result.extraLines.length;
  const groups = [
    { title: "Boxes you missed", tone: "missing", items: result.missingBoxes.map((b) => `${b.title} (${b.caption})`) },
    { title: "Lines you missed", tone: "missing", items: result.missingLines.map((l) => `${name(l.from)} → ${name(l.to)}${l.label ? `: ${l.label}` : ""}`) },
    { title: "Not in the lesson", tone: "extra", items: [...result.extraBoxes.map(name), ...result.extraLines.map((p) => p.split(" ~ ").map(name).join(" – "))] },
  ] as const;
  return (
    <>
      <p className="max-w-[62ch] text-[16px] leading-relaxed text-zinc-300">
        {perfect ? "Exactly like the lesson. Can you also explain each line in one sentence?" : `You have ${result.rightBoxes.length} of ${design.boxes.length} boxes and ${result.rightLines.length} of ${design.lines.length} lines.`}
        {result.extraBoxes.length + result.extraLines.length > 0 && " An extra box or line isn't always wrong. Can you say why it's there?"}
      </p>
      <div className="mt-5 grid gap-6 sm:grid-cols-3">
        {groups
          .filter((g) => g.items.length > 0)
          .map((g) => (
            <div key={g.title}>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold text-zinc-100">
                <span className="size-2 rounded-full" style={{ background: LINE_COLOR[g.tone] }} aria-hidden />
                {g.title}
              </h3>
              <ul className="mt-2 space-y-1 text-[15px] leading-relaxed text-zinc-400">
                {g.items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          ))}
      </div>
    </>
  );
}

function Board({ lesson, design, extras }: { lesson: PatternDefinition; design: Design; extras: Box[] }) {
  const phone = useMediaQuery("(max-width: 639px)");
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [pairs, setPairs] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  /** After checking: show the lesson's design or the reader's own. */
  const [showLesson, setShowLesson] = useState(true);
  const [testing, setTesting] = useState(false);
  const report = useRef<HTMLHeadingElement>(null);

  const all = useMemo(() => new Map([...design.boxes, ...extras].map((b) => [b.id, b])), [design, extras]);
  const names = useMemo(() => new Map([...all.values()].map((b) => [b.id, b.title])), [all]);
  const tray = useMemo(() => [...all.values()].toSorted((a, b) => a.title.localeCompare(b.title)), [all]);
  const answer = useMemo(() => arrange(design, phone ? "TB" : "LR"), [design, phone]);
  const color = CATEGORY_META[lesson.category].color;

  const add = (id: string) => {
    setPlaced((p) => [...p, { id, ...freeSpot(p, phone ? 2 : 3) }]);
    setPicked(null);
  };
  const remove = (id: string) => {
    setPlaced((p) => p.filter((b) => b.id !== id));
    setPairs((p) => p.filter((pair) => !pair.split(" ~ ").includes(id)));
    setPicked(null);
  };
  /** First box, then second box: draws the line between them, or removes it. */
  const pick = (id: string) => {
    if (picked && picked !== id) {
      const pair = pairOf(picked, id);
      setPairs((p) => (p.includes(pair) ? p.filter((x) => x !== pair) : [...p, pair]));
    }
    setPicked(picked ? null : id);
  };
  const check = () => {
    setTesting(false);
    setPicked(null);
    setShowLesson(true);
    setResult(compare(design, placed.map((b) => b.id), pairs));
  };

  useEffect(() => {
    if (result) report.current?.focus();
  }, [result]);

  const lessonView = !!result && showLesson;
  const spots = lessonView ? answer : placed;
  const nodes = spots.map((spot) => {
    let tone: Tone = picked === spot.id ? "picked" : "plain";
    if (result) tone = lessonView ? (result.rightBoxes.some((b) => b.id === spot.id) ? "right" : "missing") : result.extraBoxes.includes(spot.id) ? "extra" : "right";
    return boxNode(spot, all.get(spot.id)!, tone, result ? undefined : pick);
  });
  const edges: LineEdge[] = lessonView
    ? design.lines.map((l) => lineEdge(pairOf(l.from, l.to), l.from, l.to, spots, { arrow: true, tone: result.rightLines.includes(l) ? "right" : "missing" }, l.label))
    : pairs.map((p) => {
        const [source, target] = p.split(" ~ ");
        return lineEdge(p, source, target, spots, { tone: !result ? "plain" : result.extraLines.includes(p) ? "extra" : "right" });
      });

  if (testing) {
    return <TestDrive lesson={lesson} design={design} placed={placed} pairs={pairs} boxes={all} onFix={() => setTesting(false)} onCompare={check} />;
  }

  let hint = "Tap a box, then tap the box it talks to. The same two again remove the line. Drag a box to move it.";
  if (placed.length === 0) hint = "Not all of these boxes belong in this design. Pick the ones you need.";
  else if (picked) hint = `Now tap the box that ${names.get(picked)} talks to.`;

  return (
    <div className="mt-5">
      <p className="mb-5 max-w-[74ch] text-[16px] leading-relaxed text-zinc-300">{rich(lesson.intent, color)}</p>

      <div className={result ? "" : "grid gap-4 lg:grid-cols-[230px_1fr]"}>
        {!result && (
          <section aria-label="Boxes to choose from">
            <ul className="flex flex-wrap gap-2 lg:flex-col">
              {tray.map((b) => {
                const Icon = ICONS[b.icon];
                const used = placed.some((p) => p.id === b.id);
                return (
                  <li key={b.id} className="min-w-0">
                    <button
                      type="button"
                      disabled={used}
                      onClick={() => add(b.id)}
                      className="flex w-full items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-left text-[14px] font-medium leading-snug text-zinc-100 transition-colors hover:border-zinc-500 disabled:border-zinc-800 disabled:bg-transparent disabled:text-zinc-500"
                    >
                      <Icon size={15} className="shrink-0" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{b.title}</span>
                        <span className="block truncate text-[12.5px] font-normal text-zinc-400 max-sm:hidden">{b.caption}</span>
                      </span>
                      {used ? <Check size={15} className="shrink-0" aria-label="on the board" /> : <Plus size={15} className="shrink-0 text-zinc-400" aria-hidden />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <div>
          {result && (
            <fieldset className="mb-3 inline-flex rounded-xl border border-zinc-700 p-1">
              <legend className="sr-only">Show</legend>
              {([true, false] as const).map((v) => (
                <button
                  key={String(v)}
                  type="button"
                  aria-pressed={showLesson === v}
                  onClick={() => setShowLesson(v)}
                  className={`rounded-lg px-3 py-1.5 text-[14px] font-medium transition-colors ${showLesson === v ? "bg-zinc-800 text-zinc-50" : "text-zinc-400 hover:text-zinc-100"}`}
                >
                  {v ? "The lesson's design" : "Your drawing"}
                </button>
              ))}
            </fieldset>
          )}
          <Canvas
            key={String(lessonView)}
            nodes={nodes}
            edges={edges}
            label={lessonView ? "The lesson's design" : "Your drawing"}
            empty="Tap a box to put it here."
            onMove={result ? undefined : (id, x, y) => setPlaced((p) => p.map((b) => (b.id === id ? { id, x, y } : b)))}
          />
          {!result && (
            <>
              <p className="mt-3 min-h-[24px] text-[15px] text-zinc-400" aria-live="polite">
                {hint}
              </p>
              {pairs.length > 0 && (
                <p className="sr-only">
                  Lines: {pairs.map((p) => p.split(" ~ ").map((id) => names.get(id)).join(" and ")).join(", ")}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPicked(null);
                    setTesting(true);
                  }}
                  disabled={placed.length < 2}
                  className={PRIMARY}
                >
                  <Play size={16} aria-hidden /> Run my design
                </button>
                <button type="button" onClick={check} disabled={placed.length < 2} className={SECONDARY}>
                  <Check size={16} aria-hidden /> Compare with the lesson
                </button>
                {picked ? (
                  <button type="button" onClick={() => remove(picked)} className={SECONDARY}>
                    <Trash2 size={16} aria-hidden /> Remove {names.get(picked)}
                  </button>
                ) : (
                  placed.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPlaced([]);
                        setPairs([]);
                      }}
                      className={SECONDARY}
                    >
                      <Eraser size={16} aria-hidden /> Start over
                    </button>
                  )
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <section className={result ? "mt-6" : "sr-only"}>
        <h2 ref={report} tabIndex={-1} className="mb-2 text-[21px] font-semibold tracking-tight text-zinc-50 outline-none">
          {result ? "How close you were" : "Not compared yet"}
        </h2>
        {result && (
          <>
            <Report design={design} result={result} names={names} />
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={lessonUrl(lesson.id)} className={PRIMARY}>
                Play the lesson <ArrowRight size={16} aria-hidden />
              </a>
              <button type="button" onClick={() => setResult(null)} className={SECONDARY}>
                Keep drawing
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/** Loads the lesson, and a few boxes from related lessons that don't belong. */
async function loadBoard(id: PatternId) {
  const lesson = await loadLesson(id);
  const design = designOf(lesson);
  const track = CATEGORY_META[lesson.category].track;
  const related = (lesson.guide?.related ?? []).filter((r) => canDraw(r.id) && CATEGORY_META[lessonInfo(r.id).category].track === track).slice(0, 3);
  const others = await Promise.all(related.map((r) => loadLesson(r.id).then(designOf)));
  return { lesson, design, extras: extraBoxes(design, others, 3) };
}

/** Whole systems come first: those can be broken too. */
const GROUPS = CATEGORIES.toSorted((a, b) => Number(b === "caseStudies") - Number(a === "caseStudies")).map((c) => ({ label: c === "caseStudies" ? "Whole systems (we break these)" : CATEGORY_META[c].label, lessons: DRAWABLE.filter((l) => l.category === c) })).filter((g) => g.lessons.length > 0);
const FIRST: PatternId = "urlShortener";

export default function DrawIt() {
  const [id, setId] = useState<PatternId>(() => {
    const wanted = new URLSearchParams(window.location.search).get("lesson");
    return DRAWABLE.find((l) => l.id === wanted)?.id ?? FIRST;
  });
  const [board, setBoard] = useState<Awaited<ReturnType<typeof loadBoard>> | null>(null);
  const [error, setError] = useState<unknown>(null);
  if (error) throw error; // shows the error page

  useEffect(() => {
    let live = true;
    loadBoard(id).then((b) => live && setBoard(b), (err: unknown) => live && setError(err));
    return () => {
      live = false;
    };
  }, [id]);

  const choose = (next: PatternId) => {
    setId(next);
    window.history.replaceState(null, "", drawUrl(next));
  };
  const surprise = () => {
    const rest = DRAWABLE.filter((l) => l.id !== id);
    choose(rest[Math.floor(Math.random() * rest.length)].id);
  };

  return (
    <PracticePage way="draw" title="Draw it, then defend it" intro="Choose the boxes and join them with lines. Then we run your design, break it, and ask you: what happens now?" wide>
      <div className="mt-7 flex flex-wrap items-end gap-3">
        <label className="min-w-0 max-sm:w-full">
          <span className="mb-1.5 block text-[14px] font-medium text-zinc-400">Lesson</span>
          <select value={id} onChange={(e) => choose(e.target.value as PatternId)} className="h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-[15px] text-zinc-100">
            {GROUPS.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="button" onClick={surprise} className={SECONDARY}>
          <Shuffle size={16} aria-hidden /> Surprise me
        </button>
      </div>
      {board ? <Board key={board.lesson.id} {...board} /> : <div className="min-h-[560px]" />}
    </PracticePage>
  );
}
