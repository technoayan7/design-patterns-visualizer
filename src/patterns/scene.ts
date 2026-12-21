import type {
  EdgeVariant,
  GroupNodeData,
  HeapEntry,
  HeapKind,
  InfraNodeData,
  StackLayer,
  StackNodeData,
  Metric,
  NodeProp,
  PatternConfig,
  PayloadNodeData,
  SimEdge,
  SimNode,
  SimStep,
  Side,
  Tone,
  UmlNodeData,
} from "./types";

type UmlInput = Omit<UmlNodeData, "kind" | "props" | "methods"> & {
  props?: NodeProp[];
  methods?: string[];
};

type InfraInput = Omit<InfraNodeData, "kind" | "props"> & { props?: NodeProp[] };

interface PacketInput {
  edge: string;
  label: string;
  tone?: Tone;
  reverse?: boolean;
  /** Start later, in packet-durations. */
  delay?: number;
}

interface EdgeOptions {
  variant?: EdgeVariant;
  label?: string;
  sh?: Side;
  th?: Side;
}

interface StepInput {
  title: string;
  narrative: string;
  insight: string;
  code: string;
  active?: string[];
  packet?: PacketInput;
  /** More packets flying at the same time (a burst of requests). */
  traffic?: PacketInput[];
  /** nodeId → method name highlighted on that card for this step only */
  calls?: Record<string, string>;
}

/**
 * Imperative scene builder. Mutate nodes/edges/heap, then call `step()` to freeze
 * an immutable snapshot. Every snapshot is self-contained, which makes step-back,
 * scrubbing and URL-restored state trivial.
 */
export class Scene {
  private nodes = new Map<string, SimNode>();
  private edges = new Map<string, SimEdge>();
  private heap = new Map<string, HeapEntry>();
  private metrics = new Map<string, Metric>();
  readonly steps: SimStep[] = [];

  uml(id: string, x: number, y: number, input: UmlInput): this {
    this.nodes.set(id, {
      id,
      x,
      y,
      data: { kind: "uml", props: [], methods: [], ...input },
    });
    return this;
  }

  payload(id: string, x: number, y: number, data: Omit<PayloadNodeData, "kind">): this {
    this.nodes.set(id, { id, x, y, data: { kind: "payload", ...data } });
    return this;
  }

  /** Infrastructure box: client, load balancer, server, cache, broker, database… */
  infra(id: string, x: number, y: number, input: InfraInput): this {
    this.nodes.set(id, { id, x, y, data: { kind: "infra", props: [], ...input } });
    return this;
  }

  /** Labelled box drawn around `members` (use with `layout: "auto"`). */
  group(id: string, input: Omit<GroupNodeData, "kind" | "width" | "height">): this {
    this.nodes.set(id, { id, x: 0, y: 0, data: { kind: "group", ...input } });
    return this;
  }

  /** 2.5D stack of tilted layers (bottom first). */
  stack(id: string, x: number, y: number, input: Omit<StackNodeData, "kind" | "spread"> & { spread?: number }): this {
    this.nodes.set(id, { id, x, y, data: { kind: "stack", spread: 0, ...input } });
    return this;
  }

  patchStack(id: string, patch: Partial<Omit<StackNodeData, "kind">>): this {
    const node = this.nodes.get(id);
    if (node && node.data.kind === "stack") node.data = { ...node.data, ...patch };
    return this;
  }

  /** Change one layer of a stack (its state, detail or label). */
  layer(id: string, layerId: string, patch: Partial<StackLayer>): this {
    const node = this.nodes.get(id);
    if (node && node.data.kind === "stack") {
      node.data = { ...node.data, layers: node.data.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)) };
    }
    return this;
  }

  patchInfra(id: string, patch: Partial<Omit<InfraNodeData, "kind">>): this {
    const node = this.nodes.get(id);
    if (node && node.data.kind === "infra") node.data = { ...node.data, ...patch };
    return this;
  }

  /** Adds or removes a member of a group (e.g. a consumer joining a consumer group). */
  groupMembers(id: string, members: string[]): this {
    const node = this.nodes.get(id);
    if (node && node.data.kind === "group") node.data = { ...node.data, members };
    return this;
  }

  /** A live number tile (hit rate, latency…). Same label overwrites. */
  metric(label: string, value: string | number, options: { tone?: Tone; bar?: number } = {}): this {
    this.metrics.set(label, { label, value: String(value), ...options });
    return this;
  }

  has(id: string): boolean {
    return this.nodes.has(id);
  }

  patch(id: string, patch: Partial<UmlNodeData>): this {
    const node = this.nodes.get(id);
    if (node && node.data.kind === "uml") node.data = { ...node.data, ...patch };
    return this;
  }

  patchPayload(id: string, patch: Partial<Omit<PayloadNodeData, "kind">>): this {
    const node = this.nodes.get(id);
    if (node && node.data.kind === "payload") node.data = { ...node.data, ...patch };
    return this;
  }

  prop(id: string, key: string, value: string | number, tone?: Tone): this {
    const node = this.nodes.get(id);
    if (!node || (node.data.kind !== "uml" && node.data.kind !== "infra")) return this;
    const props = node.data.props.slice();
    const at = props.findIndex((p) => p.key === key);
    const next: NodeProp = { key, value: String(value), tone };
    if (at === -1) props.push(next);
    else props[at] = next;
    node.data = { ...node.data, props };
    return this;
  }

  move(id: string, x: number, y: number): this {
    const node = this.nodes.get(id);
    if (node) {
      node.x = x;
      node.y = y;
    }
    return this;
  }

  remove(id: string): this {
    this.nodes.delete(id);
    for (const node of this.nodes.values()) {
      if (node.data.kind === "group" && node.data.members.includes(id)) {
        node.data = { ...node.data, members: node.data.members.filter((m) => m !== id) };
      }
    }
    for (const [edgeId, edge] of this.edges) {
      if (edge.source === id || edge.target === id) this.edges.delete(edgeId);
    }
    return this;
  }

  edge(id: string, source: string, target: string, options: EdgeOptions = {}): this {
    this.edges.set(id, {
      id,
      source,
      target,
      variant: options.variant ?? "call",
      label: options.label,
      sh: options.sh ?? "r",
      th: options.th ?? "l",
    });
    return this;
  }

  unedge(id: string): this {
    this.edges.delete(id);
    return this;
  }

  mem(name: string, value: string | number, kind: HeapKind = "value"): this {
    this.heap.set(name, { name, value: String(value), kind });
    return this;
  }

  free(name: string): this {
    this.heap.delete(name);
    return this;
  }

  step(input: StepInput): this {
    const calls = input.calls ?? {};
    const nodes: SimNode[] = [...this.nodes.values()].map((node) => {
      const method = calls[node.id];
      const data =
        node.data.kind === "uml" ? { ...node.data, activeMethod: method } : { ...node.data };
      return { ...node, data };
    });
    for (const p of [input.packet, ...(input.traffic ?? [])]) {
      if (p && !this.edges.has(p.edge)) throw new Error(`Scene: packet references unknown edge "${p.edge}"`);
    }
    const toPacket = (p: PacketInput) => ({
      edgeId: p.edge,
      label: p.label,
      tone: p.tone ?? ("accent" as const),
      reverse: p.reverse,
      delay: p.delay,
    });
    this.steps.push({
      title: input.title,
      narrative: input.narrative,
      insight: input.insight,
      codeTag: input.code,
      nodes,
      edges: [...this.edges.values()].map((e) => ({ ...e })),
      active: input.active ?? [],
      packet: input.packet ? toPacket(input.packet) : undefined,
      traffic: input.traffic?.length ? input.traffic.map(toPacket) : undefined,
      metrics: this.metrics.size ? [...this.metrics.values()].map((m) => ({ ...m })) : undefined,
      heap: [...this.heap.values()].map((h) => ({ ...h })),
    });
    return this;
  }
}

/* ------------------------------ config readers ------------------------------ */

export function readBool(config: PatternConfig, key: string, fallback = false): boolean {
  const value = config[key];
  return typeof value === "boolean" ? value : fallback;
}

export function readString<T extends string>(config: PatternConfig, key: string, allowed: readonly T[], fallback: T): T {
  const value = config[key];
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

export function readList<T extends string>(config: PatternConfig, key: string, allowed: readonly T[]): T[] {
  const value = config[key];
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is T => (allowed as readonly string[]).includes(v));
}

/* --------------------------------- utilities -------------------------------- */

/** FNV-1a — deterministic pseudo hash so the "data transforms" look real. */
export function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function bytes(n: number): string {
  return n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${Math.round(n)} B`;
}

export function addr(seed: string): string {
  return `0x${fnv1a(seed).slice(0, 4)}`;
}
