import type { FollowUp, Level, PatternDefinition, PatternId } from "../patterns/types";

export interface Card {
  lesson: Pick<PatternDefinition, "id" | "name" | "category">;
  question: FollowUp;
}

/** The questions still to come. Lessons take turns, so two questions in a row are rarely about the same thing. */
export interface Deck {
  level: Level;
  lessons: PatternId[];
  /** Questions already asked. */
  asked: Set<string>;
  /** Questions to ask again once the new ones run out. */
  again: Card[];
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const newDeck = (lessons: readonly PatternId[], level: Level, random = Math.random): Deck => ({ level, lessons: shuffle(lessons, random), asked: new Set(), again: [] });

const keyOf = (card: Card) => `${card.lesson.id}: ${card.question.q}`;

/** The next question, or `null` when all have been asked. Loads only the lesson the question comes from. */
export async function drawCard(
  deck: Deck,
  load: (id: PatternId) => Promise<Card["lesson"] & Pick<PatternDefinition, "interview">>,
  random = Math.random,
): Promise<Card | null> {
  while (deck.lessons.length > 0) {
    const lesson = await load(deck.lessons[0]);
    const cards = (lesson.interview?.followUps ?? []).filter((q) => q.level === deck.level).map((question) => ({ lesson, question }));
    const fresh = cards.filter((c) => !deck.asked.has(keyOf(c)));
    if (fresh.length > 0) return fresh[Math.floor(random() * fresh.length)];
    deck.lessons = deck.lessons.slice(1); // this lesson has nothing new
  }
  return deck.again[0] ?? null;
}

/** Puts an answered card away, and moves on to the next lesson. */
export function answerCard(deck: Deck, card: Card, knewIt: boolean) {
  deck.asked.add(keyOf(card));
  deck.again = deck.again.filter((c) => keyOf(c) !== keyOf(card));
  if (!knewIt) deck.again.push(card);
  if (deck.lessons[0] === card.lesson.id) deck.lessons = [...deck.lessons.slice(1), card.lesson.id];
}
