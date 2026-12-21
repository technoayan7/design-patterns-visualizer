import { abstractFactory } from "./abstractFactory";
import { adapter } from "./adapter";
import { cacheAside } from "./cacheAside";
import { chain } from "./chain";
import { circuitBreaker } from "./circuitBreaker";
import { bridge } from "./bridge";
import { builder } from "./builder";
import { command } from "./command";
import { composite } from "./composite";
import { cqrs } from "./cqrs";
import { decorator } from "./decorator";
import { facade } from "./facade";
import { factory } from "./factory";
import { interpreter } from "./interpreter";
import { loadBalancer } from "./loadBalancer";
import { iterator } from "./iterator";
import { kafkaGroups } from "./kafkaGroups";
import { mediator } from "./mediator";
import { memento } from "./memento";
import { flyweight } from "./flyweight";
import { applyAutoLayout, fitGroups } from "./layout";
import { observer } from "./observer";
import { outbox } from "./outbox";
import { prototype } from "./prototype";
import { proxy } from "./proxy";
import { retry } from "./retry";
import { saga } from "./saga";
import { singleton } from "./singleton";
import { state } from "./state";
import { strategy } from "./strategy";
import { templateMethod } from "./templateMethod";
import { visitor } from "./visitor";
import type { Category, PatternConfig, PatternDefinition, PatternId, PatternSnippets, SimStep } from "./types";

/** Drawer order: grouped by category, which is also the ↑/↓ navigation order. */
export const PATTERNS: PatternDefinition[] = [
  factory,
  abstractFactory,
  builder,
  prototype,
  singleton,
  decorator,
  adapter,
  bridge,
  composite,
  proxy,
  facade,
  flyweight,
  observer,
  strategy,
  command,
  interpreter,
  iterator,
  mediator,
  memento,
  state,
  chain,
  templateMethod,
  visitor,
  circuitBreaker,
  retry,
  saga,
  outbox,
  cqrs,
  // HLD
  loadBalancer,
  cacheAside,
  kafkaGroups,
];

export const PATTERN_BY_ID = Object.fromEntries(PATTERNS.map((p) => [p.id, p])) as Partial<
  Record<PatternId, PatternDefinition>
>;

export const CATEGORIES: Category[] = ["creational", "structural", "behavioral", "distributed", "scaling", "caching", "messaging"];

export function isPatternId(value: string | null): value is PatternId {
  return value !== null && value in PATTERN_BY_ID;
}

export function getPattern(id: PatternId): PatternDefinition {
  return PATTERN_BY_ID[id] ?? PATTERNS[0];
}

/** Runs the scene builder and, for `layout: "auto"` patterns, the dagre pass. */
export function buildSteps(pattern: PatternDefinition, config: PatternConfig, anti: boolean): SimStep[] {
  const steps = anti ? pattern.anti.build(config) : pattern.build(config);
  return pattern.layout === "auto" ? applyAutoLayout(steps) : fitGroups(steps);
}

const snippetCache = new Map<PatternId, Promise<PatternSnippets>>();

export function loadSnippets(pattern: PatternDefinition): Promise<PatternSnippets> {
  let hit = snippetCache.get(pattern.id);
  if (!hit) {
    hit = pattern.snippets().then((m) => m.default);
    hit.catch(() => snippetCache.delete(pattern.id));
    snippetCache.set(pattern.id, hit);
  }
  return hit;
}

export type { PatternDefinition, PatternId } from "./types";
