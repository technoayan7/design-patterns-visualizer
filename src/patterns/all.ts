import { loadLesson } from "./index";
import { LESSONS } from "./catalog";

/** Every lesson, fully loaded, for tests and scripts. The site itself must not import this: it would download them all. */
export const PATTERNS = await Promise.all(LESSONS.map((l) => loadLesson(l.id)));
