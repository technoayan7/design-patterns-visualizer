import { describe, expect, it } from "vitest";
import { PATTERNS } from "./all";
import { buildSteps } from "./index";
import { estimateSize, type LayoutDirection } from "./layout";
import { buildRefactor } from "./refactor";
import { anchor, boxesHit, curve, labelBox, overlaps, pointOn, type Rect } from "./route";
import type { Control, PatternConfig, PatternDefinition, SimStep } from "./types";

/** Every value one control can take, as config changes. */
function valuesOf(control: Control): PatternConfig[] {
  if (control.type === "toggle") return [{ [control.key]: true }, { [control.key]: false }];
  if (control.type === "select") return control.options.map((o) => ({ [control.key]: o.value }));
  return [];
}

/** All option combinations a reader can click together (lists: each value alone, and full lists). */
function configsOf(pattern: PatternDefinition): PatternConfig[] {
  let configs: PatternConfig[] = [pattern.defaultConfig];
  for (const control of pattern.controls) {
    const values = valuesOf(control);
    if (values.length > 0) configs = configs.flatMap((c) => values.map((v) => ({ ...c, ...v })));
  }
  const appends = pattern.controls.flatMap((c) => (c.type === "append" ? [c] : []));
  const lists = new Map<string, string[][]>();
  for (const a of appends) {
    const values = appends.filter((x) => x.key === a.key).map((x) => x.value);
    lists.set(a.key, [[], ...values.map((v) => [v]), Array.from({ length: a.max }, (_, i) => values[i % values.length]), Array<string>(a.max).fill(values[values.length - 1])]);
  }
  for (const [key, options] of lists) configs = configs.flatMap((c) => [c, ...options.map((list) => ({ ...c, [key]: list }))]);
  return [...new Map(configs.map((c) => [JSON.stringify(c), c])).values()];
}

/** Boxes on boxes, lines through boxes, and labels that hide a box or each other. */
function clashes(steps: SimStep[]): string[] {
  const found = new Set<string>();
  for (const { nodes, edges } of steps) {
    const boxes = new Map<string, Rect>(nodes.flatMap((n) => (n.data.kind === "group" ? [] : [[n.id, { x: n.x, y: n.y, ...estimateSize(n) }] as const])));
    const ids = [...boxes.keys()];
    ids.forEach((a, i) => {
      for (const b of ids.slice(i + 1)) if (overlaps(boxes.get(a)!, boxes.get(b)!)) found.add(`box ${a} on box ${b}`);
    });
    const labels = new Map<string, Rect>();
    for (const edge of edges) {
      const source = boxes.get(edge.source);
      const target = boxes.get(edge.target);
      if (!source || !target) continue;
      const line = curve(anchor(source, edge.sh), edge.sh, anchor(target, edge.th), edge.th, edge.via);
      for (const id of boxesHit(line, boxes)) found.add(`line ${edge.id} through ${id}`);
      const text = edge.label ?? (edge.variant === "inherit" ? "extends" : undefined);
      if (!text) continue;
      const { w, h } = labelBox(text);
      const p = pointOn(line, edge.labelAt ?? 0.5);
      const rect = { x: p.x - w / 2, y: p.y - h / 2, w, h };
      for (const [id, box] of boxes) if (overlaps(rect, box, 4)) found.add(`label "${text}" (${edge.id}) on box ${id}`);
      for (const [id, other] of labels) if (overlaps(rect, other, 2)) found.add(`label "${text}" (${edge.id}) on the label of ${id}`);
      labels.set(edge.id, rect);
    }
  }
  return [...found];
}

const DIRECTIONS: LayoutDirection[] = ["LR", "TB"];

describe.each(PATTERNS.map((p) => [p.id, p] as const))("%s diagram", (_id, pattern) => {
  it.each(DIRECTIONS)("keeps boxes, lines and labels apart (%s)", (direction) => {
    const problems = new Set<string>();
    const check = (view: string, steps: SimStep[]) => clashes(steps).forEach((c) => problems.add(`${view}: ${c}`));
    for (const config of configsOf(pattern)) {
      check("with", buildSteps(pattern, config, false, direction));
      check("without", buildSteps(pattern, config, true, direction));
    }
    check("step by step", buildRefactor(pattern, undefined, undefined, direction));
    expect([...problems].join("\n")).toBe("");
  });
});
