import type { IconName } from "../components/flow/icons";

/** Tracks are the top-level sections of the library; each category belongs to one. */
export type Track = "lld" | "hld" | "infra";
export const TRACKS: readonly Track[] = ["lld", "hld", "infra"];

export type Category =
  // LLD: principles and design patterns
  | "principles"
  | "creational"
  | "structural"
  | "behavioral"
  | "distributed"
  // HLD: system-design building blocks
  | "scaling"
  | "traffic"
  | "caching"
  | "databases"
  | "messaging"
  | "architecture"
  | "security"
  | "reliability"
  | "caseStudies"
  // Infra: containers and Kubernetes
  | "containers"
  | "orchestration";

/** Every id the app knows about, in no particular order (the drawer order lives in index.ts). */
export const ALL_PATTERN_IDS = [
  // principles
  "solid",
  // creational
  "factory",
  "abstractFactory",
  "builder",
  "prototype",
  "singleton",
  // structural
  "adapter",
  "bridge",
  "composite",
  "decorator",
  "facade",
  "flyweight",
  "proxy",
  // behavioral
  "chain",
  "command",
  "interpreter",
  "iterator",
  "mediator",
  "memento",
  "observer",
  "state",
  "strategy",
  "templateMethod",
  "visitor",
  // distributed / resilience
  "circuitBreaker",
  "retry",
  "saga",
  "outbox",
  "cqrs",
  // HLD building blocks
  "loadBalancer",
  "cacheAside",
  "kafkaGroups",
  "apiGateway",
  "rateLimiter",
  "cdn",
  "dbReplication",
  "sharding",
  "capTheorem",
  "pubSub",
  "idempotency",
  "microservices",
  "dbIndexes",
  "sqlVsNoSql",
  "authTokens",
  "distributedLock",
  "monitoring",
  // HLD case studies: whole systems built from the blocks above
  "urlShortener",
  "newsFeed",
  "chatSystem",
  "rideSharing",
  "paymentSystem",
  "notificationSystem",
  // Infra
  "dockerLayers",
  "containerVsVm",
  "k8sBasics",
  "rollingUpdate",
  "hpa",
  "selfHealing",
] as const;
export type PatternId = (typeof ALL_PATTERN_IDS)[number];
/** Languages whose listings are complete programs (compiled and run by `npm run snippets`). */
export type ProgramLang = "java" | "cpp" | "go" | "python" | "rust";
export const PROGRAM_LANGS: readonly ProgramLang[] = ["java", "cpp", "go", "python", "rust"];
/** Real-world reference listings for system-design lessons: config files and CLI sessions. */
export type RefLang = "nginx" | "redis" | "kafka" | "dockerfile" | "yaml" | "shell" | "sql";
export const REF_LANGS: readonly RefLang[] = ["nginx", "redis", "kafka", "dockerfile", "yaml", "shell", "sql"];
export type Lang = ProgramLang | RefLang;
/** Every code tab, in display order. A lesson shows the ones its snippets provide. */
export const LANGS: readonly Lang[] = [...PROGRAM_LANGS, ...REF_LANGS];
export function isProgramLang(lang: Lang): lang is ProgramLang {
  return (PROGRAM_LANGS as readonly string[]).includes(lang);
}
export type Tone = "accent" | "neutral" | "success" | "danger" | "warning";
export type Side = "l" | "r" | "t" | "b";

export type Stereotype = "class" | "interface" | "abstract" | "client" | "singleton" | "external" | "god";

/** A single field rendered inside a UML card. Changing `value` triggers a flash. */
export type NodeProp = {
  key: string;
  value: string;
  tone?: Tone;
};

export type UmlNodeData = {
  kind: "uml";
  title: string;
  stereotype: Stereotype;
  icon: IconName;
  props: NodeProp[];
  methods: string[];
  activeMethod?: string;
  tone?: Tone;
  /** Declared but not yet instantiated (dashed, translucent). */
  ghost?: boolean;
  /** Pulsing halo, used for the Singleton core. */
  glow?: boolean;
  note?: string;
};

export type PayloadLayer = {
  id: string;
  label: string;
  tone: Tone;
  color: string;
};

export type PayloadNodeData = {
  kind: "payload";
  title: string;
  /** Outermost first. */
  layers: PayloadLayer[];
  core: string;
  size: string;
  hash: string;
};

/** Health of an infrastructure box. "down" greys it out with a cross. */
export type InfraStatus = "up" | "busy" | "down";

/** A piece of infrastructure (client, load balancer, server, Redis, Kafka partition, database…). */
export type InfraNodeData = {
  kind: "infra";
  title: string;
  /** Small caption above the title, e.g. "load balancer", "redis · cache". */
  caption: string;
  icon: IconName;
  props: NodeProp[];
  status?: InfraStatus;
  /** 0–1: drawn as a load bar (CPU, memory, queue depth…). */
  load?: number;
  tone?: Tone;
  ghost?: boolean;
};

/** What happened to a layer on this step (drives its colour and badge). */
export type LayerState = "cached" | "rebuilt" | "new" | "idle" | "removed";

export interface StackLayer {
  id: string;
  label: string;
  /** Small right-hand detail: size, command, version… */
  detail?: string;
  state?: LayerState;
}

/**
 * A 2.5D stack of tilted planes: Docker image layers, hardware → OS → runtime → app,
 * the network stack. `spread` pulls the planes apart (0 = packed, 1 = exploded).
 */
export type StackNodeData = {
  kind: "stack";
  title: string;
  caption: string;
  icon: IconName;
  /** Bottom first: the first layer is drawn at the bottom of the stack. */
  layers: StackLayer[];
  spread: number;
  /** Highlighted layer id. */
  focus?: string;
  tone?: Tone;
};

/**
 * A labelled box drawn behind its members (a Kafka topic around its partitions, a consumer
 * group around its consumers). Groups cannot be edge endpoints; size is computed from members.
 */
export type GroupNodeData = {
  kind: "group";
  title: string;
  /** Node ids, or other group ids (a Kubernetes node inside a cluster, a pod inside a node). */
  members: string[];
  icon?: IconName;
  tone?: Tone;
  /** Filled in by the layout pass. */
  width?: number;
  height?: number;
};

export type SimNodeData = UmlNodeData | PayloadNodeData | InfraNodeData | GroupNodeData | StackNodeData;

export interface SimNode {
  id: string;
  x: number;
  y: number;
  data: SimNodeData;
}

export type EdgeVariant = "call" | "inherit" | "compose" | "chaos";

export interface SimEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  variant: EdgeVariant;
  sh: Side;
  th: Side;
  /** Points the line passes through to get around other boxes. Set by the layout. */
  via?: Waypoint[];
  /** Where the label sits on the line, 0 to 1. Set by the layout. */
  labelAt?: number;
}

/** A point on a line, with the direction the line passes through it. */
export interface Waypoint {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export interface Packet {
  edgeId: string;
  label: string;
  tone: Tone;
  /** Travel target → source (return values). */
  reverse?: boolean;
  /** Start later, in packet-durations (traffic bursts stagger their packets). */
  delay?: number;
}

/** A live number shown as a tile above the state panel (hit rate, latency, lag…). */
export interface Metric {
  label: string;
  value: string;
  tone?: Tone;
  /** 0–1: optional fill bar under the value. */
  bar?: number;
}

export type HeapKind = "ref" | "value" | "new" | "null" | "error";

export interface HeapEntry {
  name: string;
  value: string;
  kind: HeapKind;
}

/** A fully self-contained snapshot of the simulation at one instant. */
export interface SimStep {
  title: string;
  narrative: string;
  insight: string;
  codeTag: string;
  nodes: SimNode[];
  edges: SimEdge[];
  active: string[];
  packet?: Packet;
  /** Extra packets that fly at the same time as `packet` (a burst of requests). */
  traffic?: Packet[];
  metrics?: Metric[];
  heap: HeapEntry[];
}

export type ConfigValue = string | boolean | string[];
export type PatternConfig = Record<string, ConfigValue>;

export interface ControlOption {
  value: string;
  label: string;
  icon: IconName;
}

export type Control =
  | { type: "toggle"; key: string; label: string; icon: IconName }
  | { type: "select"; key: string; label: string; options: ControlOption[] }
  | { type: "append"; key: string; label: string; icon: IconName; value: string; max: number }
  | { type: "reset"; key: string; label: string; icon: IconName; to: string[] };

/** LLD patterns provide all five program languages; HLD lessons pick a few plus reference tabs. */
export type CodeSource = Partial<Record<Lang, string>>;

export interface PatternPreview {
  nodes: Array<[number, number]>;
  edges: Array<[number, number]>;
}

export interface PatternDefinition {
  id: PatternId;
  name: string;
  category: Category;
  tagline: string;
  intent: string;
  controls: Control[];
  defaultConfig: PatternConfig;
  build: (config: PatternConfig) => SimStep[];
  /** Code listings live in their own module so they load lazily, per pattern. */
  snippets: () => Promise<{ default: PatternSnippets }>;
  anti: {
    title: string;
    build: (config: PatternConfig) => SimStep[];
  };
  preview: PatternPreview;
  /**
   * "auto" ignores the x/y given to Scene and lays nodes out with dagre
   * (left → right), using the union of every step so positions stay stable.
   */
  layout?: "manual" | "auto";
  /** When to reach for it, when not to, and how it relates to its neighbours. */
  guide?: PatternGuide;
  /** How to talk about it in an interview, from beginner to senior. */
  interview?: InterviewCard;
  /**
   * Refactoring walkthrough: an ordered list of moves that turn the anti-pattern
   * graph (union of `anti.build(defaultConfig)`) into the pattern graph
   * (union of `build(defaultConfig)`). See src/patterns/refactor.ts.
   */
  refactor?: RefactorMove[];
}

export interface PatternGuide {
  /** 2–4 short bullets. Markdown-ish: `code`, **bold**, *em*. */
  useWhen: string[];
  /** 2–4 short bullets: costs, over-engineering traps, better alternatives. */
  avoidWhen: string[];
  /** 2–4 related patterns, each with one line on how it differs or combines. */
  related: Array<{ id: PatternId; note: string }>;
}

/** Who a follow-up question is for, easiest first. */
export const LEVELS = ["beginner", "experienced", "senior"] as const;
export type Level = (typeof LEVELS)[number];

export interface FollowUp {
  level: Level;
  q: string;
  a: string;
}

export interface InterviewCard {
  /** What to say in the first 60 seconds. 2–4 sentences. */
  pitch: string;
  /** The follow-ups interviewers usually ask, each with a short answer. At least one per level. */
  followUps: FollowUp[];
  /** The trade-offs worth naming out loud. */
  tradeoffs: string[];
  /** Back-of-envelope numbers worth remembering. */
  numbers?: string[];
}

export interface RefactorMove {
  title: string;
  narrative: string;
  insight: string;
  /** A «tag» in the *pattern* snippets (`snippets.code`) that this move introduces. */
  code: string;
  /** Anti-graph node or edge ids to remove in this move (a removed node takes its edges with it). */
  cut?: string[];
  /** Pattern-graph node ids to bring in (an id that already exists is morphed into the pattern version). */
  add?: string[];
  /** Pattern-graph edge ids to draw (both endpoints must be on stage by then). */
  wire?: string[];
}

export interface PatternSnippets {
  code: CodeSource;
  anti: CodeSource;
}
