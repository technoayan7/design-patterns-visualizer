import { StrictMode, Suspense, lazy } from "react";
import { MotionConfig } from "framer-motion";
import { createRoot } from "react-dom/client";
import "./index.css";
import { Home } from "./components/home/Home";
import { isPatternId } from "./patterns";

// The lesson player (React Flow, code panel) only loads when a lesson is opened.
const App = lazy(() => import("./App"));
const inLesson = isPatternId(new URLSearchParams(window.location.search).get("p"));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* Honour the OS "reduce motion" setting for every framer animation. */}
    <MotionConfig reducedMotion="user">
      {inLesson ? (
        <Suspense fallback={null}>
          <App />
        </Suspense>
      ) : (
        <Home />
      )}
    </MotionConfig>
  </StrictMode>,
);
