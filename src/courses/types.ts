import type { IconName } from "../components/flow/icons";
import type { PatternId } from "../patterns/catalog";
import type { Lang, SimStep } from "../patterns/types";

/** One line of a course's list: what it is called, and where else on the site it is taught. */
export interface TopicInfo {
  /** Unique in its course. Used in the address: `/courses/go#slices`. */
  id: string;
  name: string;
  /** Full lessons that show the same thing in more detail. */
  lessons?: PatternId[];
  /** More words to find it by. */
  words?: string;
}

export interface CourseInfo {
  /** Used in the address: `/courses/kafka`. */
  id: string;
  name: string;
  tagline: string;
  /** Who it's for and what they can do afterwards, in one or two sentences. */
  intro: string;
  icon: IconName;
  color: string;
  sections: Array<{ name: string; topics: TopicInfo[] }>;
}

/** What a topic teaches. Short on purpose: points first, everything else only where it helps. */
export interface TopicContent {
  /** Two to five short points. `code`, **bold** and *emphasis* work in every text here. */
  points: string[];
  /** The part people get wrong. */
  mixup?: string;
  /** Things that look alike, side by side. The first cell of each row says what is compared. */
  compare?: { heads: [string, string, ...string[]]; rows: string[][] };
  /** A question to check yourself. */
  ask?: { q: string; a: string };
  /** One example, in the one language that fits. `text` has no colours. */
  code?: { lang: Lang | "text"; text: string };
  /** A small animated diagram, for things that move or that are hard to picture. */
  diagram?: () => SimStep[];
}

export type CourseContent = Record<string, TopicContent>;
