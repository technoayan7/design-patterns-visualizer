import { describe, expect, it } from "vitest";
import { applyAutoLayout } from "../patterns/layout";
import { COURSES, topicsOf } from "./catalog";
import type { CourseContent } from "./types";

const files = import.meta.glob<CourseContent>("./content/*.ts", { eager: true, import: "content" });
const contentOf = (id: string) => files[`./content/${id}.ts`] ?? {};
const wordsIn = (text: string) => text.split(/\s+/).length;

const TOPICS = COURSES.flatMap((course) => topicsOf(course).map((topic) => ({ name: `${course.id}/${topic.id}`, content: contentOf(course.id)[topic.id] })));

describe("courses", () => {
  it("have a text for every topic, and no text without a topic", () => {
    for (const course of COURSES) {
      const ids = topicsOf(course).map((t) => t.id);
      expect(new Set(ids).size, course.id).toBe(ids.length);
      expect(Object.keys(contentOf(course.id)), course.id).toEqual(ids);
    }
    expect(Object.keys(files)).toHaveLength(COURSES.length);
  });

  describe.each(TOPICS)("$name", ({ content }) => {
    it("is short", () => {
      expect(content.points.length).toBeGreaterThanOrEqual(2);
      expect(content.points.length).toBeLessThanOrEqual(5);
      for (const p of content.points) expect(wordsIn(p), p).toBeLessThanOrEqual(45);
      if (content.mixup) expect(wordsIn(content.mixup), content.mixup).toBeLessThanOrEqual(65);
      if (content.ask) expect(wordsIn(content.ask.a), content.ask.q).toBeLessThanOrEqual(90);
      if (content.code) expect(content.code.text.trim().split("\n").length).toBeLessThanOrEqual(32);
      for (const line of content.code?.text.split("\n") ?? []) expect(line.length, line).toBeLessThanOrEqual(96);
    });

    it("has a full table", () => {
      for (const row of content.compare?.rows ?? []) expect(row, row[0]).toHaveLength(content.compare!.heads.length + 1);
    });

    it("has a diagram that can be drawn and read", () => {
      if (!content.diagram) return;
      const steps = applyAutoLayout(content.diagram());
      expect(steps.length).toBeLessThanOrEqual(5);
      for (const step of steps) {
        expect(wordsIn(step.narrative), step.title).toBeLessThanOrEqual(35);
        const ids = step.nodes.map((n) => n.id);
        for (const id of step.active) expect(ids, `${step.title}: ${id}`).toContain(id);
        for (const e of step.edges) expect(ids, step.title).toEqual(expect.arrayContaining([e.source, e.target]));
        for (const p of [step.packet, ...(step.traffic ?? [])]) if (p) expect(p.label.length, p.label).toBeLessThanOrEqual(22);
        for (const { data } of step.nodes) if (data.kind === "infra") for (const p of data.props) expect(p.value.length, p.value).toBeLessThanOrEqual(26);
      }
    });
  });
});
