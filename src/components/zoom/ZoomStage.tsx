import { useEffect, useMemo, useRef } from "react";
import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, ViewportPortal, getViewportForBounds, useNodesInitialized, useNodesState, useReactFlow, type Viewport } from "@xyflow/react";
import { motion, useIsPresent, usePresenceData, useReducedMotion } from "framer-motion";
import { Plus } from "lucide-react";
import { withAlpha } from "../../lib/theme";
import { PALETTE, modeOf, useTheme } from "../../lib/themeMode";
import type { SimStep } from "../../patterns/types";
import { StageContext, toFlow, type FlowNode } from "../flow/flowTypes";
import { edgeTypes, nodeTypes } from "../flow/nodeTypes";

/** One flight between two levels: into a box, or back out of it. `box` is on the outer level. */
export interface Flight {
  to: "in" | "out" | "none";
  box?: string;
}

export const FLY_MS = 750;
/** How small the inner level is while you are still outside. */
const FAR = 0.18;
/** Height of the bar that says where you are. */
const BAR = 56;

interface Props {
  step: SimStep;
  /** Changes with every step, so its messages are sent again. */
  stepKey: string;
  accent: string;
  /** The flight that brings you here. */
  arrival: Flight;
  /** Boxes you can go into. */
  doors: ReadonlyArray<{ box: string; label: string }>;
  onEnter: (box: string) => void;
  label: string;
}

function Stage({ step, stepKey, accent, arrival, doors, onEnter, label }: Props) {
  const { theme } = useTheme();
  const palette = PALETTE[theme];
  const flow = useMemo(() => toFlow(step, stepKey, accent, palette.idleEdge), [step, stepKey, accent, palette.idleEdge]);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(flow.nodes);
  const { getNodes, getNodesBounds, setViewport } = useReactFlow();
  const initialized = useNodesInitialized();
  const reduceMotion = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const flying = useRef(true);

  useEffect(() => {
    // Keep the measured sizes, so the lines don't disappear between steps.
    setNodes((prev) => flow.nodes.map((n) => ({ ...n, measured: prev.find((p) => p.id === n.id)?.measured }) as FlowNode));
  }, [flow.nodes, setNodes]);

  /** The three places the camera can be: everything in view, close to one box, or far away. */
  const cameras = useRef<{ whole: () => Viewport; close: (box: string | undefined) => Viewport; far: () => Viewport } | null>(null);
  useEffect(() => {
    const size = () => ({ w: box.current?.clientWidth ?? 1, h: box.current?.clientHeight ?? 1 });
    const whole = () => {
      const { w, h } = size();
      const view = getViewportForBounds(getNodesBounds(getNodes()), w, h - BAR, 0.05, 1.25, w < 640 ? "16px" : "44px");
      return { ...view, y: view.y + BAR };
    };
    cameras.current = {
      whole,
      close: (id) => {
        const node = getNodes().find((n) => n.id === id);
        return node ? getViewportForBounds(getNodesBounds([node]), size().w, size().h, 0.05, 12, 0) : whole();
      },
      far: () => {
        const { x, y, zoom } = whole();
        const { w, h } = size();
        return { x: w / 2 + (x - w / 2) * FAR, y: h / 2 + (y - h / 2) * FAR, zoom: zoom * FAR };
      },
    };
  });

  const duration = reduceMotion ? 0 : FLY_MS;
  // Arrive: from far away when you go in, from close to the box you were in when you come back out.
  const arrive = useRef(arrival);
  useEffect(() => {
    if (!initialized || !flying.current || !cameras.current) return;
    const { to, box: from } = arrive.current;
    const { whole, close, far } = cameras.current;
    const start = to === "in" ? far() : to === "out" ? close(from) : whole();
    void setViewport(start).then(() => setViewport(whole(), { duration }));
    const timer = window.setTimeout(() => (flying.current = false), duration);
    return () => window.clearTimeout(timer);
  }, [initialized, setViewport, duration]);

  // Leave: into the box, or away from here.
  const present = useIsPresent();
  const leaving = usePresenceData() as Flight | undefined;
  const target = leaving?.to === "in" ? leaving.box : undefined;
  useEffect(() => {
    if (present || !cameras.current) return;
    void setViewport(target ? cameras.current.close(target) : cameras.current.far(), { duration });
  }, [present, target, setViewport, duration]);

  useEffect(() => {
    const observer = new ResizeObserver(() => !flying.current && cameras.current && void setViewport(cameras.current.whole()));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, [setViewport]);

  return (
    <ReactFlow
      ref={box}
      nodes={nodes}
      edges={flow.edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      minZoom={0.05}
      maxZoom={12}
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
      className="!bg-transparent"
      aria-label={label}
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} color={palette.dots} />
      <ViewportPortal>
        {present &&
          doors.map(({ box: id, label: name }) => {
            const node = nodes.find((n) => n.id === id);
            if (!node?.measured?.width) return null;
            const { x, y } = node.position;
            return (
              <button
                key={id}
                type="button"
                aria-label={name}
                title={name}
                onClick={() => onEnter(id)}
                className="group pointer-events-auto absolute cursor-zoom-in rounded-2xl outline-offset-4"
                style={{ transform: `translate(${x}px, ${y}px)`, width: node.measured.width, height: node.measured.height, zIndex: 2000 }}
              >
                <span aria-hidden className="absolute -inset-1.5 rounded-[20px] border-2 opacity-60 transition-opacity group-hover:opacity-100" style={{ borderColor: accent, boxShadow: `0 0 24px ${withAlpha(accent, 0.35)}` }} />
                <span aria-hidden className="absolute -right-5 -top-5 grid size-8 place-items-center rounded-full bg-zinc-100 text-zinc-950 shadow-lg transition-transform group-hover:scale-115">
                  <Plus size={20} strokeWidth={2.5} />
                </span>
              </button>
            );
          })}
      </ViewportPortal>
    </ReactFlow>
  );
}

/** One level of the zoom. The camera flies; this wrapper only fades. */
export function ZoomStage(props: Props) {
  const first = props.arrival.to === "none";
  return (
    <motion.div
      className="absolute inset-0"
      initial={{ opacity: first ? 1 : 0 }}
      animate={{ opacity: 1, transition: { duration: 0.4, delay: first ? 0 : 0.2 } }}
      exit={{ opacity: 0, transition: { duration: 0.45, delay: 0.25 } }}
    >
      <StageContext.Provider value={useMemo(() => ({ accent: props.accent, speed: 1, anti: false }), [props.accent])}>
        <ReactFlowProvider>
          <Stage {...props} />
        </ReactFlowProvider>
      </StageContext.Provider>
    </motion.div>
  );
}
