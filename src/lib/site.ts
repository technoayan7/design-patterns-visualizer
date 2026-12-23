export const SITE_NAME = "Software Design Visualizer";
export const SITE_DESCRIPTION =
  "Watch design patterns, system design and Kubernetes work, one step at a time. Animated lessons with runnable code. Free and open source.";
export const REPO_URL = "https://github.com/technoayan7/software-design-visualizer";

/** Lessons live at `/?p=<id>`, other pages at `/?view=<name>`; the bare address is the landing page. */
export const lessonUrl = (id: string, step?: number) => (step && step > 1 ? `/?p=${id}&step=${step}` : `/?p=${id}`);
export const roadmapUrl = (path?: string) => (path ? `/?view=roadmap&path=${path}#path` : "/?view=roadmap");
export const practiceUrl = (path?: string) => (path ? `/?view=practice&path=${path}` : "/?view=practice");
export const mockUrl = (lesson?: string) => (lesson ? `/?view=mock&lesson=${lesson}` : "/?view=mock");
export const drawUrl = (lesson?: string) => (lesson ? `/?view=draw&lesson=${lesson}` : "/?view=draw");
