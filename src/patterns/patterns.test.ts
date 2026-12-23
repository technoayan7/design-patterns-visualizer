import { describe, expect, it } from "vitest";
import { PATTERNS } from "./all";
import { LESSONS } from "./catalog";
import { buildSteps, loadSnippets } from "./index";
import { parseCode } from "./code";
import { RELATED } from "./links";
import { LANGS } from "./types";
import { tokenize } from "../components/inspector/highlight";
import { validatePattern } from "./validate";
import { Scene } from "./scene";
import { applyAutoLayout, estimateSize } from "./layout";
import { loadBalancer } from "./loadBalancer";

it("opens the right lesson for every catalog entry", () => {
  expect(PATTERNS.map((p) => p.id)).toEqual(LESSONS.map((l) => l.id));
});

it("keeps the links of the map in step with the lessons", () => {
  expect(RELATED).toEqual(Object.fromEntries(PATTERNS.map((p) => [p.id, p.guide!.related.map((r) => r.id)])));
});

describe("parseCode", () => {
  it("strips «tag» markers and records zero-based line numbers", () => {
    const parsed = parseCode("\na();\nb(); «go»\n");
    expect(parsed.lines).toEqual(["a();", "b();"]);
    expect(parsed.tags).toEqual({ go: 1 });
  });
});

describe("tokenize", () => {
  it("treats # as a comment only in Python", () => {
    expect(tokenize("x = 1 # hi", "python").at(-1)).toEqual({ kind: "comment", text: "# hi" });
    expect(tokenize("#include <x>", "cpp")[0].kind).toBe("punct");
  });
});

/** Lines of a lesson's listings that the highlighter would display differently from the source. */
async function garbledLines(pattern: (typeof PATTERNS)[number]) {
  const { code, anti } = await loadSnippets(pattern);
  return [code, anti].flatMap((set) =>
    LANGS.flatMap((lang) => parseCode(set[lang] ?? "").lines.filter((line) => tokenize(line, lang).map((t) => t.text).join("") !== line)),
  );
}

describe.each(PATTERNS.map((p) => [p.id, p] as const))("%s", (_id, pattern) => {
  it("is consistent across steps, edges and every language it ships", async () => {
    const snippets = await loadSnippets(pattern);
    expect(validatePattern(pattern, snippets)).toEqual([]);
  });

  it("highlights every listing without losing a character", async () => {
    expect(await garbledLines(pattern)).toEqual([]);
  });

  it("lays out without throwing in both modes", () => {
    for (const anti of [false, true]) {
      const steps = buildSteps(pattern, pattern.defaultConfig, anti);
      expect(steps.length).toBeGreaterThan(1);
      for (const s of steps) for (const n of s.nodes) expect(Number.isFinite(n.x + n.y)).toBe(true);
    }
  });
});

describe("interview cards", () => {
  it("are rejected when missing or when a level has no question", async () => {
    const snippets = await loadSnippets(loadBalancer);
    const interview = loadBalancer.interview!;
    const noSenior = { ...interview, followUps: interview.followUps.filter((f) => f.level !== "senior") };
    expect(validatePattern({ ...loadBalancer, interview: undefined }, snippets)).toEqual(["loadBalancer: missing interview card"]);
    expect(validatePattern({ ...loadBalancer, interview: noSenior }, snippets)).toEqual(["loadBalancer: interview needs at least 1 senior question"]);
  });
});

describe("system-design engine", () => {
  const scene = () => {
    const s = new Scene();
    s.infra("prod", 0, 0, { caption: "producer", title: "Shop", icon: "cart" });
    for (const p of ["p0", "p1", "p2"]) {
      s.infra(p, 0, 0, { caption: "partition", title: p, icon: "partition" });
      s.edge(`prod-${p}`, "prod", p);
    }
    s.group("topic", { title: "orders", members: ["p0", "p1", "p2"] });
    return s;
  };

  it("freezes traffic bursts and metrics into the step", () => {
    const s = scene();
    s.metric("lag", 3, { tone: "warning", bar: 0.3 });
    s.step({
      title: "burst",
      narrative: "n",
      insight: "i",
      code: "x",
      packet: { edge: "prod-p0", label: "m1" },
      traffic: [{ edge: "prod-p1", label: "m2", delay: 0.5 }],
    });
    const [step] = s.steps;
    expect(step.traffic).toEqual([{ edgeId: "prod-p1", label: "m2", tone: "accent", reverse: undefined, delay: 0.5 }]);
    expect(step.metrics).toEqual([{ label: "lag", value: "3", tone: "warning", bar: 0.3 }]);
  });

  it("rejects traffic on an edge that doesn't exist", () => {
    const s = scene();
    expect(() => s.step({ title: "t", narrative: "n", insight: "i", code: "x", traffic: [{ edge: "nope", label: "?" }] })).toThrow(/unknown edge/);
  });

  it("drops removed nodes from their group", () => {
    const s = scene();
    s.remove("p1").step({ title: "t", narrative: "n", insight: "i", code: "x" });
    const group = s.steps[0].nodes.find((n) => n.id === "topic");
    expect(group?.data.kind === "group" && group.data.members).toEqual(["p0", "p2"]);
  });

  it("sizes a group box around all of its members", () => {
    const s = scene();
    s.step({ title: "t", narrative: "n", insight: "i", code: "x" });
    const [step] = applyAutoLayout(s.steps);
    const group = step.nodes.find((n) => n.id === "topic")!;
    if (group.data.kind !== "group") throw new Error("not a group");
    for (const id of ["p0", "p1", "p2"]) {
      const m = step.nodes.find((n) => n.id === id)!;
      const { w, h } = estimateSize(m);
      expect(m.x).toBeGreaterThanOrEqual(group.x);
      expect(m.y).toBeGreaterThanOrEqual(group.y);
      expect(m.x + w).toBeLessThanOrEqual(group.x + group.data.width!);
      expect(m.y + h).toBeLessThanOrEqual(group.y + group.data.height!);
    }
  });

  it("wraps nested groups: cluster around node around pods", () => {
    const s = new Scene();
    for (const p of ["pod-a", "pod-b"]) s.infra(p, 0, 0, { caption: "pod", title: p, icon: "box" });
    s.infra("lb", 0, 0, { caption: "service", title: "svc", icon: "split" });
    s.edge("lb-a", "lb", "pod-a").edge("lb-b", "lb", "pod-b");
    s.group("node", { title: "node-1", members: ["pod-a", "pod-b"] });
    s.group("cluster", { title: "cluster", members: ["node"] });
    s.step({ title: "t", narrative: "n", insight: "i", code: "x" });
    const [step] = applyAutoLayout(s.steps);
    const box = (id: string) => {
      const n = step.nodes.find((x) => x.id === id)!;
      if (n.data.kind !== "group") throw new Error("not a group");
      return { x0: n.x, y0: n.y, x1: n.x + n.data.width!, y1: n.y + n.data.height! };
    };
    const node = box("node");
    const cluster = box("cluster");
    expect(cluster.x0).toBeLessThan(node.x0);
    expect(cluster.y0).toBeLessThan(node.y0);
    expect(cluster.x1).toBeGreaterThan(node.x1);
    expect(cluster.y1).toBeGreaterThan(node.y1);
  });

  it("grows a stack's height as its layers spread apart", () => {
    const s = new Scene();
    const layers = ["os", "deps", "app"].map((id) => ({ id, label: id }));
    s.stack("img", 0, 0, { title: "image", caption: "docker", icon: "layers", layers });
    s.step({ title: "t", narrative: "n", insight: "i", code: "x" });
    s.patchStack("img", { spread: 1, focus: "app" }).layer("img", "app", { state: "rebuilt" });
    s.step({ title: "t", narrative: "n", insight: "i", code: "x" });
    const [packed, exploded] = s.steps.map((st) => st.nodes[0]);
    expect(estimateSize(exploded).h).toBeGreaterThan(estimateSize(packed).h);
    expect(exploded.data.kind === "stack" && exploded.data.layers[2].state).toBe("rebuilt");
  });

  it("stacks interchangeable siblings in creation order", () => {
    const [step] = buildSteps(loadBalancer, loadBalancer.defaultConfig, false);
    const y = (id: string) => step.nodes.find((n) => n.id === id)!.y;
    expect(y("s1")).toBeLessThan(y("s2"));
    expect(y("s2")).toBeLessThan(y("s3"));
  });
});
