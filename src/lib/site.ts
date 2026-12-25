export const SITE_NAME = "Software Design Visualizer";
export const SITE_DESCRIPTION =
  "Watch design patterns, system design, AI and the cloud work, one step at a time. Animated lessons with runnable code. Free and open source.";
export const REPO_URL = "https://github.com/technoayan7/software-design-visualizer";

/** "urlShortener" is "url-shortener" in an address. */
export const slugOf = (id: string) => id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
export const idOf = (slug: string) => slug.replace(/-(.)/g, (_, c: string) => c.toUpperCase());

/** Where each page lives. `pages.ts` reads these addresses back. */
export const lessonUrl = (id: string, step?: number) => `/lessons/${slugOf(id)}${step && step > 1 ? `?step=${step}` : ""}`;
export const roadmapUrl = (path?: string) => (path ? `/roadmap?path=${path}#path` : "/roadmap");
export const practiceUrl = (path?: string) => (path ? `/practice?path=${path}` : "/practice");
export const mockUrl = (lesson?: string) => (lesson ? `/mock-interview?lesson=${lesson}` : "/mock-interview");
export const drawUrl = (lesson?: string) => (lesson ? `/draw?lesson=${lesson}` : "/draw");
export const zoomUrl = (box?: string, code = false) => `/zoom${box ? `?in=${box}${code ? "&code=1" : ""}` : ""}`;
export const foodOrderUrl = () => "/journeys/food-order";
export const mapUrl = (lesson?: string) => (lesson ? `/map?at=${slugOf(lesson)}` : "/map");
export const coursesUrl = () => "/courses";
export const courseUrl = (course: string, topic?: string) => `/courses/${course}${topic ? `#${topic}` : ""}`;
