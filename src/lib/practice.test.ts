import { describe, expect, it } from "vitest";
import { loadLesson } from "../patterns";
import { grade, keyOf, parseAnswers } from "./answers";
import { today } from "./day";
import { answerCard, drawCard, newDeck } from "./practice";

const LESSONS = ["observer", "strategy", "solid"] as const;

it("asks every question of the level once, taking turns between lessons", async () => {
  const deck = newDeck(LESSONS, "beginner");
  const asked: string[] = [];
  const from: string[] = [];
  for (let card = await drawCard(deck, loadLesson); card; card = await drawCard(deck, loadLesson)) {
    expect(card.question.level).toBe("beginner");
    asked.push(card.question.q);
    from.push(card.lesson.id);
    answerCard(deck, card, true);
  }
  const all = (await Promise.all(LESSONS.map(loadLesson))).flatMap((l) => l.interview!.followUps.filter((q) => q.level === "beginner").map((q) => q.q));
  expect(asked.toSorted()).toEqual(all.toSorted());
  expect(new Set(from.slice(0, 3)).size).toBe(3);
});

it("asks a question again, after the new ones, until you know it", async () => {
  const deck = newDeck(["observer"], "senior");
  const first = (await drawCard(deck, loadLesson))!;
  answerCard(deck, first, false);
  const seen: string[] = [];
  for (let card = await drawCard(deck, loadLesson); card && seen.length < 20; card = await drawCard(deck, loadLesson)) {
    seen.push(card.question.q);
    answerCard(deck, card, card.question.q !== first.question.q || seen.filter((q) => q === card!.question.q).length === 2);
  }
  expect(seen.slice(-2)).toEqual([first.question.q, first.question.q]);
  expect(await drawCard(deck, loadLesson)).toBeNull();
});

it("starts with the questions that are due, and leaves the others for their day", async () => {
  const beginner = (await loadLesson("observer")).interview!.followUps.filter((q) => q.level === "beginner").map((q) => q.q);
  expect(beginner.length).toBeGreaterThan(1);
  const answers = {
    [keyOf("observer", beginner[0])]: { level: "beginner", streak: 0, due: 100 },
    [keyOf("observer", beginner[1])]: { level: "beginner", streak: 1, due: 101 },
    [keyOf("observer", "A question that no longer exists")]: { level: "beginner", streak: 0, due: 90 },
    [keyOf("solid", "Another path")]: { level: "beginner", streak: 0, due: 90 },
  } as const;
  const deck = newDeck(["observer", "strategy"], "beginner", answers, 100);
  const asked: string[] = [];
  for (let card = await drawCard(deck, loadLesson); card; card = await drawCard(deck, loadLesson)) {
    asked.push(card.question.q);
    answerCard(deck, card, true);
  }
  expect(asked[0]).toBe(beginner[0]);
  expect(asked).not.toContain(beginner[1]);
  expect(new Set(asked).size).toBe(asked.length);
});

describe("when a question comes back", () => {
  it("is the next day if you missed it, then a week, a month and three months", () => {
    let a = grade(undefined, "senior", false, 100);
    expect(a).toEqual({ level: "senior", streak: 0, due: 101 });
    for (const wait of [7, 30, 90, 90]) {
      const day = a.due;
      a = grade(a, "senior", true, day);
      expect(a.due - day).toBe(wait);
    }
    expect(grade(a, "senior", false, 500)).toEqual({ level: "senior", streak: 0, due: 501 });
  });

  it("doesn't move when you know it again before its day", () => {
    const missed = grade(undefined, "beginner", false, 100);
    expect(grade(missed, "beginner", true, 100)).toBe(missed);
  });

  it("changes at midnight, local time", () => {
    expect(today(new Date(2030, 5, 2, 0, 1)) - today(new Date(2030, 5, 1, 23, 59))).toBe(1);
    expect(today(new Date(2030, 5, 1, 23, 59))).toBe(today(new Date(2030, 5, 1, 0, 1)));
  });

  it("survives empty, broken and outdated data", () => {
    for (const raw of [null, "", "{", "null", "[]", "7", '{"gone: q":{"level":"senior","streak":1,"due":5}}', '{"solid: q":{"level":"boss","streak":1,"due":5}}', '{"solid: q":null}']) {
      expect(parseAnswers(raw)).toEqual({});
    }
    const good = { "solid: q": { level: "senior", streak: 1, due: 5 } };
    expect(parseAnswers(JSON.stringify(good))).toEqual(good);
  });
});
