export const SITE_NAME = "Software Design Visualizer";
export const SITE_DESCRIPTION =
  "Watch design patterns, system design and Kubernetes work, one step at a time. Animated lessons with runnable code. Free and open source.";
export const REPO_URL = "https://github.com/technoayan7/software-design-visualizer";

/** Lessons live at `/?p=<id>`; the bare address is the landing page. */
export const lessonUrl = (id: string) => `/?p=${id}`;
