import { CATEGORY_META } from "./theme";
import { LESSONS } from "../patterns/catalog";
import type { LessonInfo } from "../patterns/types";

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Where a word may be found, best place first. */
const INDEX = LESSONS.map((lesson) => ({
  lesson,
  places: [words(lesson.name), words(lesson.keywords), words(`${lesson.tagline} ${CATEGORY_META[lesson.category].label}`)],
}));

/** 0 is the best match. A whole word beats the start of a word, in every place. */
function rank(places: string[][], term: string): number {
  let best = Infinity;
  places.forEach((list, i) => {
    if (list.includes(term)) best = Math.min(best, i * 2);
    else if (list.some((w) => w.startsWith(term))) best = Math.min(best, i * 2 + 1);
  });
  return best;
}

/** Lessons that match every word of the query, best first. Equal matches keep the menu order. */
export function searchLessons(query: string): LessonInfo[] {
  const terms = words(query);
  if (terms.length === 0) return [];
  return INDEX.map(({ lesson, places }) => ({ lesson, score: terms.reduce((sum, term) => sum + rank(places, term), 0) }))
    .filter((hit) => hit.score < Infinity)
    .sort((a, b) => a.score - b.score)
    .map((hit) => hit.lesson);
}
