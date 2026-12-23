import { expect, test } from "vitest";
import { buildSteps } from "../../patterns";
import { estimateSize } from "../../patterns/layout";
import { loadBalancer } from "../../patterns/loadBalancer";
import { DEMO_GAP, twoColumns } from "./demo";

test.each(Object.entries(DEMO_GAP))("the home page lesson keeps its boxes apart (%s)", (_, gap) => {
  const steps = twoColumns(buildSteps(loadBalancer, { ...loadBalancer.defaultConfig, crash: true }, false), gap);
  for (const step of steps) {
    const boxes = step.nodes.map((n) => ({ ...n, ...estimateSize(n) }));
    expect(boxes.map((b) => b.id).toSorted()).toEqual(["lb", "s1", "s2", "s3", "users"]);
    for (const [i, a] of boxes.entries())
      for (const b of boxes.slice(i + 1)) {
        const apart = Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h);
        expect(apart, `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(30);
      }
    expect(step.nodes.map((n) => [n.id, n.x, n.y])).toEqual(steps[0].nodes.map((n) => [n.id, n.x, n.y]));
  }
});
