import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type OnNodesChange,
} from "@xyflow/react";
import { ArrowRight, Check, Eraser, Plus, Shuffle, Trash2 } from "lucide-react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { BOX, DRAWABLE, arrange, bendAround, canDraw, compare, curveOf, designOf, extraBoxes, freeSpot, pairOf, type Box, type Design, type Placed, type Result } from "../../lib/draw";
import { drawUrl, lessonUrl } from "../../lib/site";
import { CATEGORY_META, TONE_COLOR } from "../../lib/theme";
import { modeOf, useTheme } from "../../lib/themeMode";
import { loadLesson } from "../../patterns";
import { CATEGORIES, lessonInfo } from "../../patterns/catalog";
import type { PatternDefinition, PatternId } from "../../patterns/types";
import { ICONS } from "../flow/icons";
import { rich } from "../inspector/rich";
import { PRIMARY, SECONDARY } from "../layout/buttons";
import { PracticePage } from "./PracticePage";

type Tone = "plain" | "picked" | "right" | "extra" | "missing";
type BoxNode = Node<{ box: Box; tone: Tone; onPick?: (id: string) => void }, "box">;
type LineEdge = Edge<{ tone: Tone; arrow: boolean; bend: number }, "line">;

const LINE_COLOR: Record<Tone, string> = {
  plain: "var(--color-zinc-400)",
  picked: "var(--color-zinc-100)",
  right: TONE_COLOR.success,
  extra: TONE_COLOR.warning,
  missing: TONE_COLOR.danger,
};
const TONE_NOTE: Partial<Record<Tone, string>> = { right: "right", extra: "not in the lesson", missing: "missing in your drawing" };

const BoxCard = memo(function BoxCard({ id, data: { box, tone, onPick } }: NodeProps<BoxNode>) {
  const Icon = ICONS[box.icon];
  const color = tone === "plain" ? "var(--color-zinc-600)" : LINE_COLOR[tone];
  const inside = (
    <>
      <Icon size={18} className="shrink-0 text-zinc-300" aria-hidden />
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold text-zinc-50">{box.title}</span>
        <span className="block truncate text-[12.5px] text-zinc-400">{box.caption}</span>
      </span>
      {TONE_NOTE[tone] && <span className="sr-only">, {TONE_NOTE[tone]}</span>}
    </>
  );
  const look = "flex items-center gap-2.5 rounded-xl border-2 bg-zinc-900 px-3 text-left";
  const style = { width: BOX.w, height: BOX.h, borderColor: color, borderStyle: tone === "missing" ? "dashed" : "solid" };
  return (
    <>
      {onPick ? (
        <button type="button" aria-pressed={tone === "picked"} onClick={() => onPick(id)} className={look} style={style}>
          {inside}
        </button>
      ) : (
        <div className={look} style={style}>
          {inside}
        </div>
      )}
      {/* Lines run between the middles of two boxes, behind them. */}
      {(["source", "target"] as const).map((type) => (
        <Handle key={type} type={type} position={Position.Top} isConnectable={false} style={{ top: "50%", left: "50%", opacity: 0, pointerEvents: "none" }} />
      ))}
    </>
  );
});

/** Where a line from the middle of a box towards (x, y) leaves the box. */
function border(cx: number, cy: number, x: number, y: number) {
  const dx = x - cx;
  const dy = y - cy;
  const scale = Math.min(1, (BOX.w / 2 + 4) / Math.max(Math.abs(dx), 0.01), (BOX.h / 2 + 4) / Math.max(Math.abs(dy), 0.01));
  return { x: cx + dx * scale, y: cy + dy * scale };
}

const BoxLine = memo(function BoxLine({ id, sourceX, sourceY, targetX, targetY, label, data }: EdgeProps<LineEdge>) {
  const { mid, control } = curveOf({ x: sourceX, y: sourceY }, { x: targetX, y: targetY }, data?.bend ?? 0);
  const from = border(sourceX, sourceY, control.x, control.y);
  const to = border(targetX, targetY, control.x, control.y);
  const color = LINE_COLOR[data?.tone ?? "plain"];
  const angle = (Math.atan2(to.y - control.y, to.x - control.x) * 180) / Math.PI;
  return (
    <>
      <BaseEdge
        id={id}
        path={`M${from.x},${from.y}Q${control.x},${control.y} ${to.x},${to.y}`}
        style={{ stroke: color, strokeWidth: 2, strokeDasharray: data?.tone === "missing" ? "6 5" : undefined }}
      />
      {data?.arrow && <path d="M-9,-5L0,0L-9,5Z" transform={`translate(${to.x},${to.y}) rotate(${angle})`} fill={color} />}
      {label && (
        <EdgeLabelRenderer>
          <span
            className="pointer-events-none absolute whitespace-nowrap rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[12px] text-zinc-300"
            style={{ transform: `translate(-50%, -50%) translate(${mid.x}px, ${mid.y}px)` }}
          >
            {label}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

const nodeTypes = { box: BoxCard };
const edgeTypes = { line: BoxLine };

/** The canvas. It always shows everything, so there is no need to pan or zoom. */
function Canvas({ nodes, edges, label, empty, onMove }: { nodes: BoxNode[]; edges: LineEdge[]; label: string; empty?: string; onMove?: (id: string, x: number, y: number) => void }) {
  const { theme } = useTheme();
  const { fitView } = useReactFlow();
  const wrap = useRef<HTMLDivElement>(null);
  const fit = useRef(() => {});
  useEffect(() => {
    fit.current = () => void fitView({ padding: "22px", maxZoom: 1, duration: 250 });
  }, [fitView]);

  // Fit again when boxes come or go. They are measured first; the next frame knows their size.
  const shown = nodes.map((n) => n.id).join();
  useEffect(() => {
    if (!shown) return;
    const frame = requestAnimationFrame(() => fit.current());
    return () => cancelAnimationFrame(frame);
  }, [shown]);
  useEffect(() => {
    const observer = new ResizeObserver(() => fit.current());
    if (wrap.current) observer.observe(wrap.current);
    return () => observer.disconnect();
  }, []);

  const onNodesChange: OnNodesChange<BoxNode> = (changes) => {
    for (const c of changes) if (c.type === "position" && c.position) onMove?.(c.id, c.position.x, c.position.y);
  };
  return (
    <div ref={wrap} className="relative h-[460px] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 sm:h-[560px]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={() => fit.current()}
        nodesDraggable={!!onMove}
        nodeDragThreshold={5}
        nodesFocusable={false}
        edgesFocusable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnDrag={false}
        zoomOnScroll={false}
        zoomOnPinch={false}
        zoomOnDoubleClick={false}
        preventScrolling={false}
        minZoom={0.2}
        forceColorMode={modeOf(theme)}
        className="!bg-transparent"
        aria-label={label}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} color="var(--color-zinc-700)" />
      </ReactFlow>
      {empty && nodes.length === 0 && <p className="pointer-events-none absolute inset-0 grid place-items-center px-8 text-center text-[16px] text-zinc-400">{empty}</p>}
    </div>
  );
}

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
    setPicked(null);
    setShowLesson(true);
    setResult(compare(design, placed.map((b) => b.id), pairs));
    report.current?.focus();
  };

  const lessonView = !!result && showLesson;
  const spots = lessonView ? answer : placed;
  const nodes: BoxNode[] = spots.map(({ id, x, y }) => {
    let tone: Tone = picked === id ? "picked" : "plain";
    if (result) tone = lessonView ? (result.rightBoxes.some((b) => b.id === id) ? "right" : "missing") : result.extraBoxes.includes(id) ? "extra" : "right";
    return { id, type: "box", position: { x, y }, width: BOX.w, height: BOX.h, measured: { width: BOX.w, height: BOX.h }, data: { box: all.get(id)!, tone, onPick: result ? undefined : pick } };
  });
  const bend = (from: string, to: string) => {
    const [a, b] = [from, to].map((id) => spots.find((p) => p.id === id));
    return a && b ? bendAround(a, b, spots) : 0;
  };
  const edges: LineEdge[] = lessonView
    ? design.lines.map((l) => ({ id: pairOf(l.from, l.to), type: "line", source: l.from, target: l.to, label: l.label, data: { arrow: true, bend: bend(l.from, l.to), tone: result.rightLines.includes(l) ? "right" : "missing" } }))
    : pairs.map((p) => {
        const [source, target] = p.split(" ~ ");
        return { id: p, type: "line", source, target, data: { arrow: false, bend: bend(source, target), tone: !result ? "plain" : result.extraLines.includes(p) ? "extra" : "right" } };
      });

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
          <ReactFlowProvider>
            <Canvas
              key={String(lessonView)}
              nodes={nodes}
              edges={edges}
              label={lessonView ? "The lesson's design" : "Your drawing"}
              empty="Tap a box to put it here."
              onMove={result ? undefined : (id, x, y) => setPlaced((p) => p.map((b) => (b.id === id ? { id, x, y } : b)))}
            />
          </ReactFlowProvider>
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
                <button type="button" onClick={check} disabled={placed.length < 2} className={PRIMARY}>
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

const GROUPS = CATEGORIES.map((c) => ({ label: CATEGORY_META[c].label, lessons: DRAWABLE.filter((l) => l.category === c) })).filter((g) => g.lessons.length > 0);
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
    <PracticePage way="draw" title="Draw it yourself" intro="Choose the boxes, join them with lines, then compare your drawing with the lesson." wide>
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
