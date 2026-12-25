import { COURSES, courseInfo, topicsOf } from "../courses/catalog.ts";
import type { CourseInfo } from "../courses/types.ts";
import { LESSONS, isPatternId, lessonInfo } from "../patterns/catalog.ts";
import type { LessonInfo, PatternId } from "../patterns/types.ts";
import { SITE_DESCRIPTION, SITE_NAME, courseUrl, coursesUrl, drawUrl, foodOrderUrl, idOf, lessonUrl, mapUrl, mockUrl, practiceUrl, roadmapUrl, slugOf, zoomUrl } from "./site.ts";
import { CATEGORY_META } from "./theme.ts";

/** What search engines and link previews show for a page. */
export interface PageInfo {
  path: string;
  title: string;
  description: string;
  /** Preview picture, in `public/`. */
  image: string;
}

export const VIEWS = ["home", "courses", "foodOrder", "zoom", "map", "roadmap", "practice", "mock", "draw"] as const;
export type View = (typeof VIEWS)[number];

const info = (path: string, title: string, description: string): PageInfo => ({ path, title: `${title} · ${SITE_NAME}`, description, image: "/og.jpg" });

export const VIEW_INFO: Record<View, PageInfo> = {
  home: { path: "/", title: `${SITE_NAME}: animated design patterns and system design`, description: SITE_DESCRIPTION, image: "/og.jpg" },
  courses: info(coursesUrl(), "Courses", "Ten short courses on the tools you use at work: Go, Java and Spring Boot, Kafka, MySQL, Redis, Docker, Kubernetes, AWS, Prometheus and Grafana. In simple words."),
  foodOrder: info(foodOrderUrl(), "What happens when you order food", "Follow one food order from your phone to the kitchen and back. An animated journey through a gateway, copies of a service, a database and a queue, in simple words."),
  zoom: info(zoomUrl(), "Zoom into a payment system", "Fly from a whole payment system into one service, then into the design pattern inside it, and down to the code. Animated, in simple words."),
  map: info(mapUrl(), "Map of software design", "All lessons as one living map: see how design patterns, system design, AI and the cloud fit together. Lessons light up as you learn them."),
  roadmap: info(roadmapUrl(), "Roadmap", "Learning paths for your first job, for mid-level, senior and staff interviews, for Kubernetes and the cloud, and for AI. Each one lists what to learn, in order."),
  practice: info(practiceUrl(), "Interview practice", "Software design interview questions with short answers, for beginners, experienced engineers and senior or staff engineers. Missed questions come back later."),
  mock: info(mockUrl(), "Mock interview", "Practise a system design or low-level design interview: one question, 45 minutes and six timed parts. Then compare your notes with a worked answer."),
  draw: info(drawUrl(), "Draw it, then defend it", "Draw a system from memory. Then watch it run, see it break, and answer the question every interviewer asks: what happens now?"),
};

const PATTERN_GROUPS = ["creational", "structural", "behavioral"];
/** "Observer" alone could be anything, so say that it's a design pattern. */
const fullName = ({ name, category }: LessonInfo) => (PATTERN_GROUPS.includes(category) ? `${name} design pattern` : name);

const KIND = {
  lld: "An animated software design lesson, with runnable code in five languages and interview questions.",
  hld: "An animated system design lesson, with failures you can cause, runnable code and interview questions.",
  ai: "An animated lesson on AI systems in simple words, with runnable code and interview questions.",
  infra: "An animated infrastructure lesson, with real config files and interview questions.",
} as const;

export const lessonTitle = (lesson: LessonInfo) => `${fullName(lesson)} · ${SITE_NAME}`;

export function lessonPage(id: PatternId): PageInfo {
  const lesson = lessonInfo(id);
  return {
    path: lessonUrl(id),
    title: lessonTitle(lesson),
    description: `${lesson.tagline}. ${KIND[CATEGORY_META[lesson.category].track]}`,
    image: `/og/${slugOf(id)}.jpg`,
  };
}

export const coursePage = (course: CourseInfo): PageInfo =>
  info(courseUrl(course.id), `${course.name} course`, `${course.tagline}. ${topicsOf(course).length} short topics with small animated diagrams, in simple words.`);

export const ALL_PAGES: PageInfo[] = [...VIEWS.map((v) => VIEW_INFO[v]), ...COURSES.map(coursePage), ...LESSONS.map((l) => lessonPage(l.id))];

/** Which page an address belongs to, or `null` when there is no such page. */
export function pageAt(pathname: string): { lesson: PatternId } | { course: CourseInfo } | { view: View } | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  const view = VIEWS.find((v) => VIEW_INFO[v].path === path);
  if (view) return { view };
  const course = path.startsWith("/courses/") && courseInfo(path.slice("/courses/".length));
  if (course) return { course };
  const id = idOf(path.replace(/^\/lessons\//, ""));
  return path.startsWith("/lessons/") && isPatternId(id) ? { lesson: id } : null;
}

/** Links used to look like `/?p=<id>` and `/?view=<name>`. Gives their new address, or `null` for any other link. */
export function movedTo(search: string, hash = ""): string | null {
  const params = new URLSearchParams(search);
  const id = params.get("p");
  const view = VIEWS.find((v) => v === params.get("view"));
  const path = isPatternId(id) ? lessonUrl(id) : view && VIEW_INFO[view].path;
  if (!path) return null;
  params.delete("p");
  params.delete("view");
  return `${path}${params.size > 0 ? `?${params}` : ""}${hash}`;
}
