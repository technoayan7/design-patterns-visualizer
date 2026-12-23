import { createContext, useContext } from "react";
import { MarkerType, type Edge, type Node } from "@xyflow/react";
import { NIGHT_LINE } from "../../lib/night";
import { ANTI_COLOR, toneColor } from "../../lib/theme";
import type { EdgeVariant, GroupNodeData, InfraNodeData, Packet, PayloadNodeData, SimStep, StackNodeData, UmlNodeData, Waypoint } from "../../patterns/types";

export type Emphasis = "active" | "idle" | "dim";
export type Role = "caller" | "callee";

/** The light that reaches a box in this step. */
export interface Arrival {
  /** Changes with every step, so the effect plays again. */
  key: string;
  /** In multiples of the time a light needs for one line. */
  after: number;
}

type FlowExtras = {
  emphasis: Emphasis;
  role?: Role;
  /** Missing when this step sends nothing here. */
  arrival?: Arrival;
};

export type UmlFlowData = UmlNodeData & FlowExtras;
export type PayloadFlowData = PayloadNodeData & FlowExtras;
export type UmlFlowNode = Node<UmlFlowData, "uml">;
export type PayloadFlowNode = Node<PayloadFlowData, "payload">;
export type InfraFlowData = InfraNodeData & FlowExtras;
export type GroupFlowData = GroupNodeData & FlowExtras;
export type InfraFlowNode = Node<InfraFlowData, "infra">;
export type GroupFlowNode = Node<GroupFlowData, "group">;
export type StackFlowData = StackNodeData & FlowExtras;
export type StackFlowNode = Node<StackFlowData, "stack">;
export type FlowNode = UmlFlowNode | PayloadFlowNode | InfraFlowNode | GroupFlowNode | StackFlowNode;

export interface PacketData {
  key: string;
  label: string;
  color: string;
  reverse: boolean;
  /** Seconds-free: multiples of the packet duration. */
  delay: number;
}

export type PacketEdgeData = {
  variant: EdgeVariant;
  color: string;
  active: boolean;
  dim: boolean;
  /** A light has been here before: the line stays lit. */
  travelled: boolean;
  label?: string;
  /** Path chosen by the layout, see SimEdge. */
  via?: Waypoint[];
  labelAt?: number;
  /** Every packet riding this edge on this step (the main one plus any traffic). */
  packets: PacketData[];
};
export type PacketFlowEdge = Edge<PacketEdgeData, "packet">;

export interface StageState {
  accent: string;
  speed: number;
  anti: boolean;
}

export const StageContext = createContext<StageState>({ accent: "#0ea5e9", speed: 1, anti: false });
export const useStage = () => useContext(StageContext);

const lightsOf = (step: SimStep): Packet[] => [step.packet, ...(step.traffic ?? [])].filter((p) => p !== undefined);

/** The lines that lights have used before this step. */
export const travelledLines = (steps: readonly SimStep[], index: number): ReadonlySet<string> => new Set(steps.slice(0, index).flatMap((s) => lightsOf(s).map((p) => p.edgeId)));

/** A line that has been used shines a bit more than one that hasn't. */
const USED_LINE = "#7f9bdc";
const NONE: ReadonlySet<string> = new Set();

export function toFlow(step: SimStep, stepKey: string, accent: string, travelled = NONE): { nodes: FlowNode[]; edges: PacketFlowEdge[] } {
  const active = new Set(step.active);
  const packetEdge = step.packet ? step.edges.find((e) => e.id === step.packet!.edgeId) : undefined;
  const caller = packetEdge ? (step.packet!.reverse ? packetEdge.target : packetEdge.source) : undefined;
  const callee = packetEdge ? (step.packet!.reverse ? packetEdge.source : packetEdge.target) : undefined;

  const emphasisOf = (id: string): Emphasis => (active.size === 0 ? "idle" : active.has(id) ? "active" : "dim");
  const membersOf = new Map(step.nodes.flatMap((n) => (n.data.kind === "group" ? [[n.id, n.data.members] as const] : [])));
  const litGroup = (id: string, seen = new Set<string>()): boolean => {
    if (active.has(id)) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return (membersOf.get(id) ?? []).some((m) => litGroup(m, seen));
  };

  // When the first light reaches each box.
  const arrivals = new Map<string, Arrival>();
  for (const p of lightsOf(step)) {
    const edge = step.edges.find((e) => e.id === p.edgeId);
    if (!edge) continue;
    const to = p.reverse ? edge.source : edge.target;
    const after = (p.delay ?? 0) + 1;
    if (after < (arrivals.get(to)?.after ?? Infinity)) arrivals.set(to, { key: stepKey, after });
  }

  const nodes = step.nodes.map((n): FlowNode => {
    const role: Role | undefined = n.id === caller ? "caller" : n.id === callee ? "callee" : undefined;
    const position = { x: n.x, y: n.y };
    const d = n.data;
    if (d.kind === "group") {
      // A group is lit when any member is; it never dims below its members.
      const lit = active.size === 0 || litGroup(n.id);
      return {
        id: n.id,
        type: "group",
        position,
        width: d.width,
        height: d.height,
        zIndex: -1,
        draggable: false,
        selectable: false,
        data: { ...d, emphasis: lit ? (active.size === 0 ? "idle" : "active") : "dim" },
      };
    }
    const emphasis = emphasisOf(n.id);
    const arrival = arrivals.get(n.id);
    if (d.kind === "uml") return { id: n.id, type: "uml", position, data: { ...d, emphasis, role, arrival } };
    if (d.kind === "infra") return { id: n.id, type: "infra", position, data: { ...d, emphasis, role, arrival } };
    if (d.kind === "stack") return { id: n.id, type: "stack", position, data: { ...d, emphasis, role, arrival } };
    return { id: n.id, type: "payload", position, data: { ...d, emphasis, role, arrival } };
  });
  // Groups first so they paint underneath their members; outer (bigger) groups before inner ones.
  const area = (n: FlowNode) => (n.type === "group" ? (n.width ?? 0) * (n.height ?? 0) : -1);
  nodes.sort((a, b) => area(b) - area(a));

  const riding = new Map<string, Array<{ p: Packet; i: number }>>();
  lightsOf(step).forEach((p, i) => {
    const list = riding.get(p.edgeId) ?? [];
    list.push({ p, i });
    riding.set(p.edgeId, list);
  });

  const edges = step.edges.map((e): PacketFlowEdge => {
    const carried = riding.get(e.id) ?? [];
    const carrying = carried.length > 0;
    const touchesActive = active.has(e.source) && active.has(e.target);
    const color =
      e.variant === "chaos"
        ? ANTI_COLOR
        : carrying
          ? toneColor(carried[0].p.tone, accent)
          : touchesActive
            ? accent
            : travelled.has(e.id)
              ? USED_LINE
              : NIGHT_LINE;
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
        travelled: travelled.has(e.id),
        dim: active.size > 0 && !touchesActive && !carrying,
        via: e.via,
        labelAt: e.labelAt,
        label: e.label ?? (e.variant === "inherit" ? "extends" : undefined),
        packets: carried.map(({ p, i }) => ({
          key: `${stepKey}:${e.id}:${i}`,
          label: p.label,
          color: toneColor(p.tone, accent),
          reverse: !!p.reverse,
          delay: p.delay ?? 0,
        })),
      },
    };
  });

  return { nodes, edges };
}
