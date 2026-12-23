import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  type EdgeTypes,
  type NodeTypes,
  type OnNodesChange,
} from "@xyflow/react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { TriangleAlert } from "lucide-react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import type { Playback } from "../../hooks/usePlayback";
import { alreadyInView, fitsReadably, frameView, pickFocus, shows } from "../../lib/camera";
import { ANTI_COLOR, PACKET_BASE_MS, SPRING, withAlpha } from "../../lib/theme";
import type { PatternConfig, PatternDefinition, SimStep } from "../../patterns/types";
import { PALETTE, modeOf, type Theme } from "../../lib/themeMode";
import { PacketEdge } from "./PacketEdge";
import { GroupNode } from "./GroupNode";
import { InfraNode } from "./InfraNode";
import { PayloadNode } from "./PayloadNode";
import { StackNode } from "./StackNode";
import { PlaybackDock } from "./PlaybackDock";
import { TriggerChips } from "./TriggerChips";
import { UmlNode } from "./UmlNode";
import { StageContext, toFlow, type FlowNode } from "./flowTypes";

const nodeTypes: NodeTypes = { uml: UmlNode, payload: PayloadNode, infra: InfraNode, group: GroupNode, stack: StackNode };
const edgeTypes: EdgeTypes = { packet: PacketEdge };
/** Space kept between the diagram and the stage edges or panels. */
const GAP = { wide: { side: 36, end: 28 }, phone: { side: 10, end: 12 } } as const;

interface Props {
  pattern: PatternDefinition;
  steps: SimStep[];
  playback: Playback;
  accent: string;
  anti: boolean;
  config: PatternConfig;
  onConfigChange: (config: PatternConfig) => void;
  theme: Theme;
  /** Quiz mode: clicking a node answers the pending question. */
  onNodeClick?: (nodeId: string) => void;
  /** Overlay shown top-right (quiz prompt / score). */
  overlay?: ReactNode;
  /** Shown in the top-left panel (split view label, coupling score). */
  caption?: ReactNode;
  compact?: boolean;
  /** Zoom in on each step's boxes when the whole diagram is too small to read. */
  follow: boolean;
  /** Left out when following isn't available (the quiz needs every box in view). */
  onFollowChange?: (follow: boolean) => void;
}

function endsOf(step: SimStep, edgeId?: string): string[] {
  const edge = step.edges.find((e) => e.id === edgeId);
  return edge ? [edge.source, edge.target] : [];
}

/** Quiz mode: Enter or Space on a box answers with it, like a click. */
function answerByKey(event: KeyboardEvent<HTMLElement>, onAnswer: (nodeId: string) => void) {
  const id = (event.target as HTMLElement).matches(".react-flow__node") && (event.target as HTMLElement).dataset.id;
  if (!id || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  event.stopPropagation();
  onAnswer(id);
}

function Stage(props: Props) {
  const { pattern, steps, playback, accent, anti, config, onConfigChange, theme, onNodeClick, overlay, caption, compact, follow, onFollowChange } = props;
  const palette = PALETTE[theme];
  const step = steps[playback.index];
  const stepKey = `${playback.index}:${step.codeTag}:${step.packet?.label ?? ""}`;
  const flow = useMemo(() => toFlow(step, stepKey, accent, palette.idleEdge), [step, stepKey, accent, palette.idleEdge]);
  const [nodes, setNodes, onNodesChangeBase] = useNodesState<FlowNode>(flow.nodes);
  const { getNodes, getNodesBounds, getViewport, setViewport } = useReactFlow();
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const initialized = useNodesInitialized();
  const containerRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const [tooBig, setTooBig] = useState(false);
  const draggedIds = useRef(new Set<string>());

  const onNodesChange: OnNodesChange<FlowNode> = useCallback(
    (changes) => {
      for (const change of changes) {
        if (change.type === "position" && change.dragging) draggedIds.current.add(change.id);
      }
      onNodesChangeBase(changes);
    },
    [onNodesChangeBase],
  );

  // Merge new snapshot data; only positions the user dragged by hand survive.
  useEffect(() => {
    setNodes((prev) => {
      const previous = new Map(prev.map((n) => [n.id, n]));
      return flow.nodes.map((n) => {
        const old = previous.get(n.id);
        const position = old && draggedIds.current.has(n.id) ? old.position : n.position;
        // Carry measured size forward so React Flow never sees a 0×0 node between steps.
        return { ...n, position, measured: old?.measured } as FlowNode;
      });
    });
  }, [flow.nodes, setNodes]);

  // Both ends of every call in this step.
  const callEnds = useMemo(() => [step.packet, ...(step.traffic ?? [])].flatMap((p) => endsOf(step, p?.edgeId)), [step]);
  // What the step is about, widest first: every lit box and call, the main call, then its receiver.
  const focusChoices = useMemo(() => {
    const everything = [...step.active, ...callEnds];
    const main = endsOf(step, step.packet?.edgeId);
    if (main.length === 0) return [everything];
    return [everything, main, [step.packet?.reverse ? main[0] : main[1]]];
  }, [step, callEnds]);
  // Time for the step's messages to arrive, the late ones included.
  const travelMs = (PACKET_BASE_MS * (1 + Math.max(0, ...(step.traffic ?? []).map((p) => p.delay ?? 0)))) / playback.speed;
  const latestFrame = useRef<(duration: number, newStep?: boolean) => void>(() => {});
  const zoomInTimer = useRef(0);
  const cancelZoomIn = useCallback(() => {
    window.clearTimeout(zoomInTimer.current);
    zoomInTimer.current = 0;
  }, []);
  useEffect(() => cancelZoomIn, [cancelZoomIn]);

  const frame = useCallback(
    (duration: number, newStep = false) => {
      cancelZoomIn();
      const el = containerRef.current;
      const gap = el && el.clientWidth < 640 ? GAP.phone : GAP.wide;
      const all = getNodes();
      if (!el || all.length === 0) return;
      const top = (topRef.current?.offsetHeight ?? 0) + gap.end;
      const bottom = (dockRef.current?.offsetHeight ?? 0) + gap.end;
      const area = { x: gap.side, y: top, width: el.clientWidth - gap.side * 2, height: Math.max(80, el.clientHeight - top - bottom) };
      const whole = getNodesBounds(all);
      setTooBig(!fitsReadably(whole, area));
      const boundsOf = (ids: string[]) => {
        const group = all.filter((n) => ids.includes(n.id));
        return group.length > 0 ? [getNodesBounds(group)] : [];
      };
      const focus = follow ? pickFocus(area, focusChoices.flatMap(boundsOf)) : undefined;
      const [calls] = boundsOf(callEnds);
      if (newStep && focus && calls && !shows(frameView(whole, area, focus), area, calls)) {
        // The calls are too far apart to read together: show them all while the messages travel, then zoom in.
        const pan = reducedMotion ? 0 : duration;
        void setViewport(frameView(whole, area, calls), { duration: pan });
        zoomInTimer.current = window.setTimeout(() => latestFrame.current(500), pan + travelMs);
        return;
      }
      if (focus && duration > 0 && !fitsReadably(whole, area) && alreadyInView(getViewport(), area, focus)) return;
      void setViewport(frameView(whole, area, focus), { duration: reducedMotion ? 0 : duration });
    },
    [getNodes, getNodesBounds, getViewport, setViewport, focusChoices, callEnds, travelMs, follow, reducedMotion, cancelZoomIn],
  );
  useEffect(() => {
    latestFrame.current = frame;
  }, [frame]);

  // Frame once nodes have real measured sizes.
  const framed = useRef(false);
  useEffect(() => {
    if (!initialized || framed.current) return;
    framed.current = true;
    latestFrame.current(0, true);
  }, [initialized]);

  // Re-frame when the free space changes (menu opens, window resizes, panels wrap).
  useEffect(() => {
    let timer = 0;
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => latestFrame.current(300, zoomInTimer.current !== 0), 140);
    });
    for (const el of [containerRef.current, topRef.current, dockRef.current]) if (el) observer.observe(el);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  // Re-frame when boxes appear or move, and on every step while following.
  const layoutKey = flow.nodes.map((n) => `${n.id}@${n.position.x},${n.position.y}`).join("|");
  const view = `${follow}:${follow ? playback.index : ""}:${layoutKey}`;
  const lastView = useRef(view);
  const lastIndex = useRef(playback.index);
  const index = useRef(playback.index);
  useEffect(() => {
    index.current = playback.index;
  }, [playback.index]);
  // Depends on the view alone: a step change that keeps the view must not cancel a pending re-frame.
  useEffect(() => {
    if (view === lastView.current) return;
    lastView.current = view;
    const timer = window.setTimeout(() => {
      latestFrame.current(500, index.current !== lastIndex.current);
      lastIndex.current = index.current;
    }, 60);
    return () => window.clearTimeout(timer);
  }, [view]);

  const stage = useMemo(() => ({ accent, speed: playback.speed, anti }), [accent, playback.speed, anti]);

  return (
    <StageContext.Provider value={stage}>
      <ReactFlow
        ref={containerRef}
        nodes={nodes}
        edges={flow.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={onNodeClick ? (_event, node) => onNodeClick(node.id) : undefined}
        // Moving the diagram or a box by hand cancels the planned zoom.
        onMoveStart={(event) => event && cancelZoomIn()}
        onNodeDragStart={cancelZoomIn}
        onKeyDown={onNodeClick ? (event) => answerByKey(event, onNodeClick) : undefined}
        minZoom={0.1}
        maxZoom={2}
        forceColorMode={modeOf(theme)}
        attributionPosition="bottom-left"
        nodesConnectable={false}
        elementsSelectable={false}
        className={`!bg-transparent ${onNodeClick ? "quiz-mode" : ""}`}
        aria-label={`${pattern.name} diagram${anti ? " (without the pattern)" : ""}`}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.3}
          color={anti ? withAlpha(ANTI_COLOR, 0.28) : palette.dots}
        />
        {!compact && <Controls showInteractive={false} showFitView={false} position="bottom-right" className="glass-controls" />}

        <Panel position="top-center" className={`stretch-panel ${compact ? "stretch-panel-tight" : ""}`} ref={topRef}>
          <div className="flex min-w-0 max-w-full flex-col items-center gap-2">
          {caption}
          <TriggerChips
            controls={pattern.controls}
            config={config}
            accent={accent}
            onChange={onConfigChange}
            patternId={pattern.id}
          />
          <AnimatePresence>
            {anti && !caption && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={SPRING}
                className="flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[12.5px] font-medium text-rose-200 backdrop-blur-md max-sm:hidden sideways:hidden light:text-rose-700"
                style={{ borderColor: withAlpha(ANTI_COLOR, 0.5), background: withAlpha(ANTI_COLOR, 0.1) }}
              >
                <TriangleAlert size={14} color={ANTI_COLOR} />
                Without it · {pattern.anti.title}
              </motion.div>
            )}
          </AnimatePresence>
          {overlay}
          </div>
        </Panel>

        <Panel position="bottom-center" className={`stretch-panel ${compact ? "stretch-panel-tight" : ""}`} ref={dockRef}>
          <PlaybackDock
            playback={playback}
            total={steps.length}
            accent={accent}
            compact={compact}
            follow={follow}
            onFollowChange={tooBig ? onFollowChange : undefined}
          />
        </Panel>
      </ReactFlow>
    </StageContext.Provider>
  );
}

export function FlowStage(props: Props) {
  return (
    <div className="@container relative h-full w-full">
      <AnimatePresence>
        {props.anti && (
          <motion.div
            key="anti-vignette"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0 z-0"
            style={{ background: `radial-gradient(ellipse at center, transparent 40%, ${withAlpha(ANTI_COLOR, 0.12)} 100%)` }}
          />
        )}
      </AnimatePresence>
      <div
        className="pointer-events-none absolute inset-0 z-0"
        style={{ background: `radial-gradient(800px 400px at 50% 0%, ${withAlpha(props.accent, 0.08)}, transparent 70%)` }}
      />
      <ReactFlowProvider>
        {/* Namespaces layoutIds so two stages side by side never animate into each other. */}
        <LayoutGroup id={props.anti ? "stage-anti" : "stage-main"}>
          <Stage {...props} />
        </LayoutGroup>
      </ReactFlowProvider>
    </div>
  );
}
