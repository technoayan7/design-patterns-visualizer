import { describe, expect, it } from "vitest";
import { buildSteps } from "../patterns";
import { PATTERNS } from "../patterns/all";
import { GLOSSARY, splitTerms } from "./glossary";

const found = (text: string) => splitTerms(text).flatMap((p) => (p.entry ? [`${p.text} → ${p.entry.term}`] : []));

/** Every text a reader can open: the default run in both modes, the guide and the interview card. */
const lessonTexts = PATTERNS.flatMap((p) => [
  ...[false, true].flatMap((anti) => buildSteps(p, p.defaultConfig, anti).flatMap((s) => [s.narrative, s.insight])),
  ...(p.guide ? [...p.guide.useWhen, ...p.guide.avoidWhen] : []),
  ...(p.interview ? [p.interview.pitch, ...p.interview.followUps.flatMap((f) => [f.q, f.a]), ...p.interview.tradeoffs, ...(p.interview.numbers ?? [])] : []),
]);

describe("splitTerms", () => {
  it("finds plurals, other spellings and capitals at the start of a sentence", () => {
    expect(found("Quorum first. CRDTs merge. The hash ring helps.")).toEqual(["Quorum → quorum", "CRDTs → CRDT", "hash ring → consistent hashing"]);
  });

  it("prefers the longest word and ignores parts of other words", () => {
    expect(found("a network partition")).toEqual(["network partition → network partition"]);
    expect(found("podium, multi-thread, TTLx")).toEqual([]);
  });

  it("doesn't take an everyday word for a plural", () => {
    expect(found("A trie is a tree of letters. She tries again.")).toEqual(["trie → trie"]);
  });

  it("keeps every character of the text", () => {
    for (const text of lessonTexts) expect(splitTerms(text).map((p) => p.text).join("")).toBe(text);
  });
});

describe("glossary", () => {
  it("lists each word once, with a meaning short enough for a small note", () => {
    const forms = GLOSSARY.flatMap((g) => [g.term, ...(g.forms ?? [])]).map((f) => f.toLowerCase());
    expect(forms.filter((f, i) => forms.indexOf(f) !== i)).toEqual([]);
    expect(GLOSSARY.filter((g) => g.meaning.split(" ").length > 30).map((g) => g.term)).toEqual([]);
  });

  it("only has words that some lesson uses", () => {
    const used = new Set(lessonTexts.flatMap((text) => splitTerms(text.replace(/`[^`]*`/g, "")).map((p) => p.entry)));
    expect(GLOSSARY.filter((g) => !used.has(g)).map((g) => g.term)).toEqual([]);
  });
});
