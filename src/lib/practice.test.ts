import { expect, it } from "vitest";
import { loadLesson } from "../patterns";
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
