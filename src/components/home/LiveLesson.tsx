import { useEffect, useMemo, useRef, useState } from "react";
import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow } from "@xyflow/react";
import { useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, Pause, Play, RotateCcw, Zap } from "lucide-react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { lessonUrl } from "../../lib/site";
import { ANTI_COLOR, CATEGORY_META, ink, toneColor, withAlpha } from "../../lib/theme";
import { PALETTE, modeOf, useTheme } from "../../lib/themeMode";
import { buildSteps } from "../../patterns";
import type { PatternDefinition, SimStep } from "../../patterns/types";
import { StageContext, toFlow, type FlowNode } from "../flow/flowTypes";
import { edgeTypes, nodeTypes } from "../flow/nodeTypes";
import { rich } from "../inspector/rich";
import { DEMO_GAP, twoColumns } from "./demo";

/** The messages of a step are sent once per beat. A step lasts two beats: enough to read two short sentences. */
const BEAT_MS = 2900;
const BEATS = 2;
const FIT = { padding: { x: "20px", y: "26px" }, maxZoom: 1.1 } as const;

/** Only a picture: it never catches the wheel or a finger, so the page scrolls as usual. */
function Diagram({ step, beat, accent }: { step: SimStep; beat: number; accent: string }) {
  const { theme } = useTheme();
  const palette = PALETTE[theme];
  const flow = useMemo(() => toFlow(step, `${step.title}:${beat}`, accent, palette.idleEdge), [step, beat, accent, palette.idleEdge]);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(flow.nodes);
  const { fitView } = useReactFlow();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Keep the measured sizes, so the lines don't disappear between steps.
    setNodes((prev) => flow.nodes.map((n) => ({ ...n, measured: prev.find((p) => p.id === n.id)?.measured }) as FlowNode));
  }, [flow.nodes, setNodes]);

  useEffect(() => {
    const observer = new ResizeObserver(() => void fitView(FIT));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, [fitView]);

  return (
    <ReactFlow
      ref={box}
      nodes={nodes}
      edges={flow.edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      fitView
      fitViewOptions={FIT}
      minZoom={0.1}
      nodesDraggable={false}
      nodesConnectable={false}
      nodesFocusable={false}
      edgesFocusable={false}
      elementsSelectable={false}
      panOnDrag={false}
      zoomOnScroll={false}
      zoomOnPinch={false}
      zoomOnDoubleClick={false}
      preventScrolling={false}
      disableKeyboardA11y
      forceColorMode={modeOf(theme)}
      attributionPosition="bottom-left"
      className="pointer-events-none !bg-transparent [&_.react-flow__attribution]:pointer-events-auto"
      aria-label="Load Balancer diagram"
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} color={palette.dots} />
    </ReactFlow>
  );
}

/** The Load Balancer lesson, playing by itself. The button crashes a server, and the balancer sends traffic around it. */
export function LiveLesson({ lesson }: { lesson: PatternDefinition }) {
  const accent = CATEGORY_META[lesson.category].color;
  const phone = useMediaQuery("(max-width: 639px)");
  const { healthy, crash } = useMemo(() => {
    const usual = buildSteps(lesson, lesson.defaultConfig, false);
    const all = twoColumns(buildSteps(lesson, { ...lesson.defaultConfig, crash: true }, false), phone ? DEMO_GAP.phone : DEMO_GAP.wide);
    // The first two steps only introduce the boxes; start where the traffic does.
    return { healthy: all.slice(2, usual.length), crash: all.slice(usual.length) };
  }, [lesson, phone]);

  const [at, setAt] = useState({ broken: false, beat: 0 });
  const { broken, beat } = at;
  const reduceMotion = useReducedMotion();
  const [playing, setPlaying] = useState(!reduceMotion);
  const frame = useRef<HTMLElement>(null);
  const running = useInView(frame) && playing;

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setAt({ ...at, beat: at.beat + 1 }), BEAT_MS);
    return () => window.clearTimeout(timer);
  }, [running, at]);

  // The usual traffic goes round and round. After a crash, the last step stays: the site keeps working.
  const turn = Math.floor(beat / BEATS);
  const step = broken ? crash[Math.min(turn, crash.length - 1)] : healthy[turn % healthy.length];

  // Red until the balancer has noticed.
  const alarm = broken && turn < 2;

  return (
    <figure ref={frame} aria-label="A lesson you can try: Load Balancer" className="m-0 flex h-full flex-col overflow-hidden rounded-3xl border border-zinc-700 bg-zinc-900/50 transition-colors duration-300" style={alarm ? { borderColor: ANTI_COLOR } : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-zinc-800 px-4 py-3 text-[14px] sm:px-5">
        <p className="mr-auto font-semibold text-zinc-100 max-sm:sr-only">{lesson.name}</p>
        {step.metrics?.slice(0, 2).map((m) => (
          <p key={m.label} className="text-zinc-400">
            {m.label}{" "}
            <span className="font-semibold tabular-nums" style={{ color: ink(toneColor(m.tone, accent)) }}>
              {m.value}
            </span>
          </p>
        ))}
      </div>

      <div className="relative min-h-0 flex-1" style={{ background: `radial-gradient(600px 320px at 50% 0%, ${withAlpha(alarm ? ANTI_COLOR : accent, alarm ? 0.16 : 0.09)}, transparent 75%)` }}>
        <StageContext.Provider value={{ accent, speed: 1, anti: false }}>
          <ReactFlowProvider key={String(phone)}>
            <Diagram step={step} beat={beat} accent={accent} />
          </ReactFlowProvider>
        </StageContext.Provider>
      </div>

      <figcaption className="border-t border-zinc-800 px-4 py-4 sm:px-5">
        <div className="min-h-[112px] sm:min-h-[76px]" aria-live={broken ? "polite" : "off"}>
          <p className="text-[16px] font-semibold text-zinc-100" style={alarm ? { color: ink(ANTI_COLOR) } : undefined}>{step.title}</p>
          <p className="mt-1 text-[14.5px] leading-relaxed text-zinc-400">{rich(step.narrative, accent)}</p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setAt({ broken: !broken, beat: 0 });
              setPlaying(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-[15px] font-semibold transition-colors"
            style={{ borderColor: broken ? "var(--color-zinc-600)" : withAlpha(ANTI_COLOR, 0.6), background: broken ? "transparent" : withAlpha(ANTI_COLOR, 0.12), color: broken ? "var(--color-zinc-100)" : ink(ANTI_COLOR) }}
          >
            {broken ? <RotateCcw size={16} aria-hidden /> : <Zap size={16} aria-hidden />}
            {broken ? "Restart the server" : "Break it: crash a server"}
          </button>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Pause the animation" : "Play the animation"}
            className="grid size-[46px] shrink-0 place-items-center rounded-xl border border-zinc-700 text-zinc-300 transition-colors hover:border-zinc-500 hover:text-zinc-50"
          >
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <a href={lessonUrl(lesson.id)} className="group inline-flex sm:ml-auto items-center gap-1.5 py-2 text-[14.5px] font-medium text-zinc-200 underline-offset-4 hover:text-zinc-50 hover:underline">
            Open this lesson <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
          </a>
        </div>
      </figcaption>
    </figure>
  );
}
