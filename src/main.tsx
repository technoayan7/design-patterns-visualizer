import { StrictMode, Suspense, lazy, type ComponentType } from "react";
import { MotionConfig } from "framer-motion";
import { createRoot } from "react-dom/client";
import "./index.css";
import { ErrorBoundary, NotFoundPage } from "./components/ErrorPage";
import { Home } from "./components/home/Home";
import { loadCourse } from "./courses";
import type { CourseInfo } from "./courses/types";
import { movedTo, pageAt, type View } from "./lib/pages";
import { loadLesson } from "./patterns";
import type { PatternId } from "./patterns/catalog";

/** The lesson player (React Flow, code panel) and the lesson itself only load when a lesson is opened. */
const lessonPage = (id: PatternId) =>
  lazy(async () => {
    const [{ default: App }, lesson] = await Promise.all([import("./App"), loadLesson(id)]);
    return { default: () => <App initialLesson={lesson} /> };
  });

const coursePage = (course: CourseInfo) =>
  lazy(async () => {
    const [{ CoursePage }, content] = await Promise.all([import("./components/courses/CoursePage"), loadCourse(course.id)]);
    return { default: () => <CoursePage course={course} content={content} /> };
  });

const PAGES: Record<View, ComponentType> = {
  home: Home,
  courses: lazy(() => import("./components/courses/Courses")),
  foodOrder: lazy(() => import("./components/journey/FoodOrder")),
  zoom: lazy(() => import("./components/zoom/Zoom")),
  map: lazy(() => import("./components/map/LessonMap")),
  roadmap: lazy(() => import("./components/roadmap/Roadmap")),
  practice: lazy(() => import("./components/practice/Practice")),
  draw: lazy(() => import("./components/practice/DrawIt")),
  mock: lazy(() => import("./components/practice/MockInterview")),
};

const moved = movedTo(window.location.search, window.location.hash);
if (moved) window.history.replaceState(null, "", moved);
const page = pageAt(window.location.pathname);
const Page = !page ? NotFoundPage : "lesson" in page ? lessonPage(page.lesson) : "course" in page ? coursePage(page.course) : PAGES[page.view];

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      {/* Honour the OS "reduce motion" setting for every framer animation. */}
      <MotionConfig reducedMotion="user">
        <Suspense fallback={null}>
          <Page />
        </Suspense>
      </MotionConfig>
    </ErrorBoundary>
  </StrictMode>,
);
