import { createContext, useContext } from "react";
import { MarkerType, type Edge, type Node } from "@xyflow/react";
import { ANTI_COLOR, toneColor } from "../../lib/theme";
import type { EdgeVariant, PayloadNodeData, SimStep, UmlNodeData } from "../../patterns/types";

export type Emphasis = "active" | "idle" | "dim";
export type Role = "caller" | "callee";

type FlowExtras = {
  emphasis: Emphasis;
  role?: Role;
};

export type UmlFlowData = UmlNodeData & FlowExtras;
export type PayloadFlowData = PayloadNodeData & FlowExtras;
export type UmlFlowNode = Node<UmlFlowData, "uml">;
export type PayloadFlowNode = Node<PayloadFlowData, "payload">;
export type FlowNode = UmlFlowNode | PayloadFlowNode;

export interface PacketData {
  key: string;
  label: string;
  color: string;
  reverse: boolean;
}

export type PacketEdgeData = {
  variant: EdgeVariant;
  color: string;
  active: boolean;
  dim: boolean;
  label?: string;
  packet?: PacketData;
};
export type PacketFlowEdge = Edge<PacketEdgeData, "packet">;

export interface StageState {
  accent: string;
  speed: number;
  anti: boolean;
}

export const StageContext = createContext<StageState>({ accent: "#0ea5e9", speed: 1, anti: false });
export const useStage = () => useContext(StageContext);

export function toFlow(step: SimStep, stepKey: string, accent: string, idleEdge: string): { nodes: FlowNode[]; edges: PacketFlowEdge[] } {
  const active = new Set(step.active);
  const packetEdge = step.packet ? step.edges.find((e) => e.id === step.packet!.edgeId) : undefined;
  const caller = packetEdge ? (step.packet!.reverse ? packetEdge.target : packetEdge.source) : undefined;
  const callee = packetEdge ? (step.packet!.reverse ? packetEdge.source : packetEdge.target) : undefined;

  const nodes = step.nodes.map((n): FlowNode => {
    const emphasis: Emphasis = active.size === 0 ? "idle" : active.has(n.id) ? "active" : "dim";
    const role: Role | undefined = n.id === caller ? "caller" : n.id === callee ? "callee" : undefined;
    const position = { x: n.x, y: n.y };
    if (n.data.kind === "uml") {
      return { id: n.id, type: "uml", position, data: { ...n.data, emphasis, role } };
    }
    return { id: n.id, type: "payload", position, data: { ...n.data, emphasis, role } };
  });

  const edges = step.edges.map((e): PacketFlowEdge => {
    const carrying = step.packet?.edgeId === e.id;
    const touchesActive = active.has(e.source) && active.has(e.target);
    const color =
      e.variant === "chaos"
        ? ANTI_COLOR
        : carrying
          ? toneColor(step.packet!.tone, accent)
          : touchesActive
            ? accent
            : idleEdge;
    return {
      id: e.id,
      type: "packet",
      source: e.source,
      target: e.target,
      sourceHandle: `${e.sh}-s`,
      targetHandle: `${e.th}-t`,
      zIndex: carrying ? 1000 : 0,
      markerEnd: {
        type: e.variant === "inherit" ? MarkerType.Arrow : MarkerType.ArrowClosed,
        color,
        width: 18,
        height: 18,
      },
      data: {
        variant: e.variant,
        color,
        active: carrying,
        dim: active.size > 0 && !touchesActive && !carrying,
        label: e.label ?? (e.variant === "inherit" ? "extends" : undefined),
        packet: carrying
          ? {
              key: `${stepKey}:${e.id}`,
              label: step.packet!.label,
              color: toneColor(step.packet!.tone, accent),
              reverse: !!step.packet!.reverse,
            }
          : undefined,
      },
    };
  });

  return { nodes, edges };
}
