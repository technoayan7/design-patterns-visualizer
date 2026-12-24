import { describe, expect, it } from "vitest";
import { LESSONS } from "../patterns/catalog";
import { PATHS, getPath, lessonsOf, nextLesson } from "./paths";
import { parseProgress } from "./progress";
import { searchLessons } from "./search";

describe("learning paths", () => {
  it.each(PATHS.map((p) => [p.id, p] as const))("%s has no lesson twice", (_id, path) => {
    const ids = lessonsOf(path);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("'Everything' really has every lesson", () => {
    expect(lessonsOf(getPath("all")).toSorted()).toEqual(LESSONS.map((l) => l.id).toSorted());
  });

  it("offers the next unfinished lesson, and starts over for skipped ones", () => {
    const infra = getPath("infra"); // containerVsVm, dockerLayers, ecr, k8sBasics, loadBalancer, …, monitoring
    expect(nextLesson(infra, new Set())).toBe("containerVsVm");
    expect(nextLesson(infra, new Set(["dockerLayers", "ecr", "k8sBasics"]), "dockerLayers")).toBe("loadBalancer");
    expect(nextLesson(infra, new Set(["dockerLayers"]), "liveService")).toBe("containerVsVm");
    expect(nextLesson(infra, new Set(["containerVsVm"]), "observer")).toBe("dockerLayers"); // not in this path
    expect(nextLesson(infra, new Set(lessonsOf(infra)))).toBeNull();
  });
});

describe("saved progress", () => {
  it("survives empty, broken and outdated data", () => {
    const empty = { memory: {}, last: null, path: null };
    for (const raw of [null, "", "{", "null", "[]", "7", '{"done":"solid","last":3,"path":"nope"}']) expect(parseProgress(raw)).toEqual(empty);
    expect(parseProgress('{"done":["solid","gone","solid",4],"last":{"id":"gone","step":1,"total":2},"path":"staff"}', 5)).toEqual({ memory: { solid: { day: 5, times: 1 } }, last: null, path: "staff" });
  });
});

describe("search", () => {
  const first = (q: string) => searchLessons(q)[0]?.id;
  it.each([
    ["lock", "distributedLock"],
    ["JWT", "authTokens"],
    ["b-tree", "dbIndexes"],
    ["obs", "observer"],
    ["redis cache", "cacheAside"],
    ["uber", "rideSharing"],
    ["k8s", "k8sBasics"],
    ["race condition", "raceCondition"],
    ["cname", "dns"],
    ["argocd", "argoCd"],
    ["chatgpt", "aiChat"],
    ["hashicorp vault", "vault"],
    ["  Factory ", "factory"],
  ])("%s finds %s", (query, id) => expect(first(query)).toBe(id));

  it("finds nothing for nothing, and nothing for nonsense", () => {
    expect(searchLessons("  ")).toEqual([]);
    expect(searchLessons("zzzz")).toEqual([]);
  });
});
