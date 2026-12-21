import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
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
import type { Playback } from "../../hooks/usePlayback";
import { ANTI_COLOR, SPRING, withAlpha } from "../../lib/theme";
import type { PatternConfig, PatternDefinition, SimStep } from "../../patterns/types";
import { PALETTE, type ThemeMode } from "../../lib/themeMode";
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
const FIT = { padding: { top: "84px", bottom: "128px", left: "56px", right: "56px" }, maxZoom: 1.05 } as const;

interface Props {
  pattern: PatternDefinition;
  steps: SimStep[];
  playback: Playback;
  accent: string;
  anti: boolean;
  config: PatternConfig;
  onConfigChange: (config: PatternConfig) => void;
  theme: ThemeMode;
  /** Quiz mode: clicking a node answers the pending question. */
  onNodeClick?: (nodeId: string) => void;
  /** Overlay shown top-right (quiz prompt / score). */
  overlay?: ReactNode;
  /** Shown in the top-left panel (split view label, coupling score). */
  caption?: ReactNode;
  compact?: boolean;
}

function Stage({ pattern, steps, playback, accent, anti, config, onConfigChange, theme, onNodeClick, overlay, caption, compact }: Props) {
  const palette = PALETTE[theme];
  const step = steps[playback.index];
  const stepKey = `${playback.index}:${step.codeTag}:${step.packet?.label ?? ""}`;
  const flow = useMemo(() => toFlow(step, stepKey, accent, palette.idleEdge), [step, stepKey, accent, palette.idleEdge]);
  const [nodes, setNodes, onNodesChangeBase] = useNodesState<FlowNode>(flow.nodes);
  const { fitView } = useReactFlow();
  const initialized = useNodesInitialized();
  const containerRef = useRef<HTMLDivElement>(null);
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

  // Frame once nodes have real measured sizes (the initial fitView runs before that).
  const framed = useRef(false);
  useEffect(() => {
    if (!initialized || framed.current) return;
    framed.current = true;
    void fitView(FIT);
  }, [initialized, fitView]);

  // Re-frame when the canvas resizes (drawer collapse, window resize).
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let timer = 0;
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void fitView({ ...FIT, duration: 300 }), 140);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [fitView]);

  // Re-frame when the set or layout of nodes changes (e.g. Factory spawns a product).
  const signature = flow.nodes.map((n) => `${n.id}@${n.position.x},${n.position.y}`).join("|");
  const firstSignature = useRef(signature);
  useEffect(() => {
    if (signature === firstSignature.current) return;
    firstSignature.current = signature;
    const timer = window.setTimeout(() => void fitView({ ...FIT, duration: 650 }), 80);
    return () => window.clearTimeout(timer);
  }, [signature, fitView]);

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
        fitView
        fitViewOptions={FIT}
        minZoom={0.25}
        maxZoom={2}
        forceColorMode={theme}
        attributionPosition="bottom-left"
        nodesConnectable={false}
        elementsSelectable={false}
        className={`!bg-transparent ${onNodeClick ? "quiz-mode" : ""}`}
        aria-label={`${pattern.name} diagram${anti ? " (anti-pattern)" : ""}`}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.3}
          color={anti ? withAlpha(ANTI_COLOR, 0.28) : palette.dots}
        />
        {!compact && <Controls showInteractive={false} position="bottom-right" className="glass-controls" />}

        <Panel position="top-center" className="stretch-panel flex-col items-center gap-2">
          {caption}
          <TriggerChips
            controls={pattern.controls}
            config={config}
            accent={accent}
            onChange={onConfigChange}
            patternId={pattern.id}
          />
          {overlay}
        </Panel>

        <Panel position="top-left">
          <AnimatePresence>
            {anti && !caption && (
              <motion.div
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={SPRING}
                className="flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[11.5px] font-medium text-rose-200 backdrop-blur-md light:text-rose-700"
                style={{ borderColor: withAlpha(ANTI_COLOR, 0.5), background: withAlpha(ANTI_COLOR, 0.1) }}
              >
                <TriangleAlert size={13} color={ANTI_COLOR} />
                Anti-pattern · {pattern.anti.title}
              </motion.div>
            )}
          </AnimatePresence>
        </Panel>

        <Panel position="bottom-center" className="stretch-panel">
          <PlaybackDock playback={playback} total={steps.length} accent={accent} />
        </Panel>
      </ReactFlow>
    </StageContext.Provider>
  );
}

export function FlowStage(props: Props) {
  return (
    <div className="relative h-full w-full">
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
