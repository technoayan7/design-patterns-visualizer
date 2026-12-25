import { useEffect, useMemo, useRef } from "react";
import { ReactFlow, useNodesState, useReactFlow, type Rect } from "@xyflow/react";
import type { SimStep } from "../../patterns/types";
import { Stars } from "../night/Stars";
import { toFlow, type FlowNode } from "./flowTypes";
import { edgeTypes, nodeTypes } from "./nodeTypes";

const PADDING = { x: "20px", y: "26px" } as const;
const MAX_ZOOM = 1.1;
const FIT = { padding: PADDING, maxZoom: MAX_ZOOM };

interface Props {
  step: SimStep;
  /** A new number sends the messages of the step again. */
  beat: number;
  accent: string;
  /** Colour of the light behind the boxes. */
  glow: string;
  label: string;
  /** The place that all steps together need. Without it, the view fits the boxes of the first step. */
  area?: Rect;
}

/** Only a picture: it never catches the wheel or a finger, so the page scrolls as usual. */
export function SmallDiagram({ step, beat, accent, glow, label, area }: Props) {
  const flow = useMemo(() => toFlow(step, `${step.title}:${beat}`, accent), [step, beat, accent]);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(flow.nodes);
  const { fitView, fitBounds } = useReactFlow();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Keep the measured sizes, so the lines don't disappear between steps.
    setNodes((prev) => flow.nodes.map((n) => ({ ...n, measured: prev.find((p) => p.id === n.id)?.measured }) as FlowNode));
  }, [flow.nodes, setNodes]);

  useEffect(() => {
    const observer = new ResizeObserver(() => void (area ? fitBounds(area, { padding: PADDING }) : fitView(FIT)));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, [fitView, fitBounds, area]);

  return (
    <ReactFlow
      ref={box}
      nodes={nodes}
      edges={flow.edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      fitView={!area}
      fitViewOptions={FIT}
      minZoom={0.1}
      maxZoom={MAX_ZOOM}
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
      forceColorMode="dark"
      attributionPosition="bottom-left"
      className="pointer-events-none !bg-transparent [&_.react-flow__attribution]:pointer-events-auto"
      aria-label={label}
    >
      <Stars lit={step.active} color={glow} />
    </ReactFlow>
  );
}
