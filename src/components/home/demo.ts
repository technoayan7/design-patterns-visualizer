import { estimateSize } from "../../patterns/layout";
import type { SimStep } from "../../patterns/types";

/** Room between the boxes, in the diagram's own pixels. */
export const DEMO_GAP = { wide: { x: 150, y: 44 }, phone: { x: 64, y: 34 } } as const;

/**
 * The home page shows the load balancer in two columns: users above the balancer, servers beside them.
 * The lesson's own wide layout would make the text too small here.
 */
export function twoColumns(steps: SimStep[], gap: { x: number; y: number }): SimStep[] {
  const nodes = steps[0].nodes;
  const columns = [["users", "lb"], nodes.map((n) => n.id).filter((id) => id !== "users" && id !== "lb")];
  // Heights change when a box gains a row, so every step uses the tallest version of each box.
  const size = (id: string) => {
    const sizes = steps.flatMap((s) => s.nodes.filter((n) => n.id === id).map(estimateSize));
    return { w: Math.max(...sizes.map((s) => s.w)), h: Math.max(...sizes.map((s) => s.h)) };
  };
  const heights = columns.map((ids) => ids.reduce((sum, id) => sum + size(id).h, 0) + gap.y * (ids.length - 1));
  const tallest = Math.max(...heights);

  const at = new Map<string, { x: number; y: number }>();
  let x = 0;
  columns.forEach((ids, i) => {
    // A shorter column shares its spare height: half between the boxes, half around them.
    const spare = tallest - heights[i];
    const space = gap.y + spare / 2 / Math.max(1, ids.length - 1);
    let y = spare / 4;
    for (const id of ids) {
      at.set(id, { x, y });
      y += size(id).h + space;
    }
    x += Math.max(...ids.map((id) => size(id).w)) + gap.x;
  });

  return steps.map((step) => ({
    ...step,
    nodes: step.nodes.map((n) => ({ ...n, ...at.get(n.id) })),
    edges: step.edges.map((e) => ({ ...e, ...(e.source === "users" ? { sh: "b" as const, th: "t" as const } : { sh: "r" as const, th: "l" as const }), via: undefined, labelAt: undefined, label: undefined })),
  }));
}
