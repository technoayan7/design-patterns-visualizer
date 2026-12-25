import { COURSES } from "../courses/catalog";
import type { CourseInfo, TopicInfo } from "../courses/types";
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

/** Everything that matches every word of the query, best first. Equal matches keep their order. */
function find<T extends { places: string[][] }>(index: T[], query: string): T[] {
  const terms = words(query);
  if (terms.length === 0) return [];
  return index
    .map((entry) => ({ entry, score: terms.reduce((sum, term) => sum + rank(entry.places, term), 0) }))
    .filter((hit) => hit.score < Infinity)
    .sort((a, b) => a.score - b.score)
    .map((hit) => hit.entry);
}

export const searchLessons = (query: string): LessonInfo[] => find(INDEX, query).map((hit) => hit.lesson);

const TOPICS = COURSES.flatMap((course) =>
  course.sections.flatMap((section) => section.topics.map((topic) => ({ course, topic, places: [words(topic.name), words(topic.words ?? ""), words(`${course.name} ${section.name}`)] }))),
);

/** Topics of all courses. "redis cluster" finds the topic Cluster in the Redis course. */
export const searchTopics = (query: string): Array<{ course: CourseInfo; topic: TopicInfo }> => find(TOPICS, query);
