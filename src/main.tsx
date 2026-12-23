import { StrictMode, Suspense, lazy, type ComponentType } from "react";
import { MotionConfig } from "framer-motion";
import { createRoot } from "react-dom/client";
import "./index.css";
import { ErrorBoundary } from "./components/ErrorPage";
import { Home } from "./components/home/Home";
import { loadLesson } from "./patterns";
import { isPatternId, type PatternId } from "./patterns/catalog";

/** The lesson player (React Flow, code panel) and the lesson itself only load when a lesson is opened. */
const lessonPage = (id: PatternId) =>
  lazy(async () => {
    const [{ default: App }, lesson] = await Promise.all([import("./App"), loadLesson(id)]);
    return { default: () => <App initialLesson={lesson} /> };
  });

const PAGES: Record<string, ComponentType> = {
  roadmap: lazy(() => import("./components/roadmap/Roadmap")),
  practice: lazy(() => import("./components/practice/Practice")),
  draw: lazy(() => import("./components/practice/DrawIt")),
  mock: lazy(() => import("./components/practice/MockInterview")),
};

const params = new URLSearchParams(window.location.search);
const id = params.get("p");
const view = params.get("view") ?? "";
const Page = isPatternId(id) ? lessonPage(id) : Object.hasOwn(PAGES, view) ? PAGES[view] : Home;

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
