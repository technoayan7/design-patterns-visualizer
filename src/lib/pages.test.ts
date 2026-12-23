import { describe, expect, it } from "vitest";
import { LESSONS } from "../patterns/catalog";
import { ALL_PAGES, movedTo, pageAt } from "./pages";
import { lessonUrl } from "./site";

const pictures = Object.keys(import.meta.glob("/public/**/*.jpg"));

describe("pages", () => {
  it("finds every lesson by its address", () => {
    for (const { id } of LESSONS) {
      expect(lessonUrl(id)).toMatch(/^\/lessons\/[a-z0-9-]+$/);
      expect(pageAt(lessonUrl(id))).toEqual({ lesson: id });
    }
    expect(lessonUrl("urlShortener", 3)).toBe("/lessons/url-shortener?step=3");
    expect(pageAt("/lessons/observer/")).toEqual({ lesson: "observer" });
  });

  it("knows the other pages, and says when there is none", () => {
    expect(pageAt("/")).toEqual({ view: "home" });
    expect(pageAt("/mock-interview")).toEqual({ view: "mock" });
    for (const path of ["/nope", "/observer", "/lessons", "/lessons/nope", "/lessons/constructor"]) expect(pageAt(path)).toBeNull();
  });

  it("moves old links to the new address, with everything they carried", () => {
    expect(movedTo("?p=urlShortener&step=3&lang=go")).toBe("/lessons/url-shortener?step=3&lang=go");
    expect(movedTo("?view=roadmap&path=junior", "#path")).toBe("/roadmap?path=junior#path");
    expect(movedTo("?view=mock")).toBe("/mock-interview");
    expect(movedTo("?p=nope")).toBeNull();
    expect(movedTo("?step=3")).toBeNull();
  });

  it("gives every page its own title and description, of a length search engines show", () => {
    for (const key of ["path", "title", "description"] as const) expect(new Set(ALL_PAGES.map((p) => p[key])).size).toBe(ALL_PAGES.length);
    for (const p of ALL_PAGES) {
      expect(p.description.length, p.path).toBeGreaterThan(80);
      expect(p.description.length, p.path).toBeLessThanOrEqual(170);
    }
  });

  // Missing one? Run `npm run previews -- <id>`.
  it.each(ALL_PAGES.map((p) => p.image))("has the preview picture %s", (image) => expect(pictures).toContain(`/public${image}`));
});
