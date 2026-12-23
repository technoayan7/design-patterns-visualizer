import type { FollowUp, Level, PatternDefinition, PatternId } from "../patterns/types";
import { keyOf, lessonOf, type Answers } from "./answers";

export interface Card {
  lesson: Pick<PatternDefinition, "id" | "name" | "category">;
  question: FollowUp;
}

/** The questions still to come. Lessons take turns, so two questions in a row are rarely about the same thing. */
export interface Deck {
  level: Level;
  /** Keys of questions from earlier days that are due now. They come first. */
  due: string[];
  lessons: PatternId[];
  /** Questions already asked, or saved for a later day. */
  asked: Set<string>;
  /** Questions to ask again once the new ones run out. */
  again: Card[];
}

type LoadedLesson = Card["lesson"] & Pick<PatternDefinition, "interview">;

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The saved answers for these lessons and this level. */
export const answersFor = (answers: Answers, lessons: readonly PatternId[], level: Level) =>
  Object.entries(answers).filter(([key, a]) => a.level === level && (lessons as readonly string[]).includes(lessonOf(key)));

export function newDeck(lessons: readonly PatternId[], level: Level, answers: Answers = {}, day = 0, random = Math.random): Deck {
  const saved = answersFor(answers, lessons, level);
  const due = saved.filter(([, a]) => a.due <= day).toSorted(([, a], [, b]) => a.due - b.due);
  return { level, due: due.map(([key]) => key), lessons: shuffle(lessons, random), asked: new Set(saved.map(([key]) => key)), again: [] };
}

const cardKey = (card: Card) => keyOf(card.lesson.id, card.question.q);

/** The next question, or `null` when all have been asked. Loads only the lesson the question comes from. */
export async function drawCard(deck: Deck, load: (id: PatternId) => Promise<LoadedLesson>, random = Math.random): Promise<Card | null> {
  while (deck.due.length > 0) {
    const key = deck.due[0];
    const lesson = await load(lessonOf(key) as PatternId);
    const question = lesson.interview?.followUps.find((q) => keyOf(lesson.id, q.q) === key);
    if (question) return { lesson, question };
    deck.due = deck.due.slice(1); // the question was reworded or removed since
  }
  while (deck.lessons.length > 0) {
    const lesson = await load(deck.lessons[0]);
    const cards = (lesson.interview?.followUps ?? []).filter((q) => q.level === deck.level).map((question) => ({ lesson, question }));
    const fresh = cards.filter((c) => !deck.asked.has(cardKey(c)));
    if (fresh.length > 0) return fresh[Math.floor(random() * fresh.length)];
    deck.lessons = deck.lessons.slice(1); // this lesson has nothing new
  }
  return deck.again[0] ?? null;
}

/** Puts an answered card away, and moves on to the next lesson. */
export function answerCard(deck: Deck, card: Card, knewIt: boolean) {
  const key = cardKey(card);
  deck.asked.add(key);
  deck.due = deck.due.filter((k) => k !== key);
  deck.again = deck.again.filter((c) => cardKey(c) !== key);
  if (!knewIt) deck.again.push(card);
  if (deck.lessons[0] === card.lesson.id) deck.lessons = [...deck.lessons.slice(1), card.lesson.id];
}
