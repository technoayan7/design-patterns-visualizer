import type { IconName } from "../components/flow/icons";

export type Category = "creational" | "structural" | "behavioral" | "distributed";

/** Every id the app knows about, in no particular order (the drawer order lives in index.ts). */
export const ALL_PATTERN_IDS = [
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
] as const;
export type PatternId = (typeof ALL_PATTERN_IDS)[number];
export type Lang = "java" | "cpp" | "go" | "python" | "rust";
export const LANGS: readonly Lang[] = ["java", "cpp", "go", "python", "rust"];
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

export type SimNodeData = UmlNodeData | PayloadNodeData;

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
}

export interface Packet {
  edgeId: string;
  label: string;
  tone: Tone;
  /** Travel target → source (return values). */
  reverse?: boolean;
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

export type CodeSource = Record<Lang, string>;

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
