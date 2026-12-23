import { useEffect, type ReactNode } from "react";
import { ArrowRight, Check } from "lucide-react";
import { PATHS, getPath, isPathId, lessonsOf, nextLesson, type PathId } from "../../lib/paths";
import { clearProgress, setPath, useProgress } from "../../lib/progress";
import { SITE_NAME, lessonUrl, mockUrl, practiceUrl, roadmapUrl } from "../../lib/site";
import { lessonInfo } from "../../patterns/catalog";
import { PRIMARY } from "../layout/buttons";
import { SiteHeader } from "../layout/SiteHeader";
import { CycleGraph } from "./CycleGraph";
import { PathGraph } from "./PathGraph";
import { StepFlow } from "./StepFlow";
import { INTERVIEW_STEPS, STUDY_STEPS } from "./content";

const PARTS = [
  ["cycle", "How software gets made"],
  ["study", "How to study"],
  ["path", "Your path"],
  ["interview", "Interview day"],
] as const;

function Part({ id, title, intro, children }: { id: string; title: string; intro: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="border-t border-zinc-800 py-12 sm:py-16">
      <h2 id={`${id}-title`} className="text-[28px] font-semibold tracking-tight text-zinc-50">
        {title}
      </h2>
      <p className="mb-9 mt-2 max-w-[62ch] text-[16px] leading-relaxed text-zinc-400">{intro}</p>
      {children}
    </section>
  );
}

/** The goal picked on the home page, if any. */
function pathInUrl(): PathId | null {
  const wanted = new URLSearchParams(window.location.search).get("path");
  return isPathId(wanted) ? wanted : null;
}

export default function Roadmap() {
  const { done, path: saved } = useProgress();
  const pathId = saved ?? "all";
  const path = getPath(pathId);
  const ids = lessonsOf(path);
  const doneCount = ids.filter((id) => done.has(id)).length;
  const next = nextLesson(path, done);

  useEffect(() => {
    const wanted = pathInUrl();
    if (wanted) setPath(wanted);
    document.title = `Roadmap · ${SITE_NAME}`;
    // The page is drawn after the browser looked for the #part, so go there now.
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  const choose = (id: PathId) => {
    setPath(id);
    window.history.replaceState(null, "", roadmapUrl(id));
  };

  return (
    <div className="min-h-full bg-[var(--canvas)] text-zinc-300">
      <SiteHeader view="roadmap" />
      <main className="mx-auto max-w-[1240px] px-5 pb-20 sm:px-8">
        <div className="pb-10 pt-6 sm:pt-10">
          <h1 className="text-balance text-[36px] font-semibold leading-[1.1] tracking-tight text-zinc-50 sm:text-[46px]">Your roadmap</h1>
          <p className="mt-4 max-w-[58ch] text-[17px] leading-relaxed text-zinc-400">See how software gets made, pick a goal, and follow the line from the first lesson to the interview.</p>
          <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
            {PARTS.map(([id, label]) => (
              <a key={id} href={`#${id}`} className="py-1 text-zinc-200 underline decoration-zinc-600 underline-offset-[6px] hover:text-zinc-50 hover:decoration-zinc-300">
                {label}
              </a>
            ))}
          </nav>
        </div>

        <Part id="cycle" title="How software gets made" intro="Every team goes round this loop, again and again. Each lesson here helps with one of its stages. Pick a stage to see which.">
          <CycleGraph />
        </Part>

        <Part id="study" title="How to study a lesson" intro="Take one lesson at a time, and do these five things in order.">
          <StepFlow steps={STUDY_STEPS} />
        </Part>

        <Part id="path" title="Your path" intro="Pick the goal that fits you. The line shows what to learn, in order. Lessons you finish get a tick, saved in this browser.">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {PATHS.map((p) => {
              const active = p.id === pathId;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => choose(p.id)}
                  className={`flex items-start justify-between gap-2 rounded-2xl border px-4 py-3 text-left transition-colors ${active ? "border-zinc-300 bg-zinc-800" : "border-zinc-700 hover:border-zinc-500"}`}
                >
                  <span>
                    <span className="block text-[15px] font-semibold leading-snug text-zinc-100">{p.name}</span>
                    <span className="mt-0.5 block text-[13.5px] text-zinc-400">
                      {p.time} · {lessonsOf(p).length} lessons
                    </span>
                  </span>
                  {active && <Check size={17} className="mt-0.5 shrink-0 text-zinc-100" aria-hidden />}
                </button>
              );
            })}
          </div>

          <div className="mb-8 mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
            <div className="min-w-0 flex-1 basis-80">
              <p className="max-w-[60ch] text-[16px] leading-relaxed text-zinc-300">{path.goal}</p>
              <p className="mt-1 text-[14px] text-zinc-400">
                {doneCount} of {ids.length} done
                {done.size > 0 && (
                  <button
                    type="button"
                    onClick={() => window.confirm("Remove the ticks from all lessons? You can't undo this.") && clearProgress()}
                    className="ml-4 underline underline-offset-4 hover:text-zinc-100"
                  >
                    Clear all ticks
                  </button>
                )}
              </p>
            </div>
            {next && (
              <a href={lessonUrl(next)} className={PRIMARY}>
                {doneCount === 0 ? "Start" : "Next"}: {lessonInfo(next).name} <ArrowRight size={17} aria-hidden />
              </a>
            )}
          </div>

          <PathGraph
            key={pathId}
            path={path}
            done={done}
            next={next}
            finish={
              <>
                <h3 className="text-[21px] font-semibold tracking-tight text-zinc-50 md:mt-2">{next ? "Then: practise" : "All done. Now practise"}</h3>
                <p className="mb-4 mt-1 text-[15px] leading-relaxed text-zinc-400">Answer random interview questions from these lessons, out loud.</p>
                <a href={practiceUrl(pathId)} className={PRIMARY}>
                  Practise questions <ArrowRight size={17} aria-hidden />
                </a>
              </>
            }
          />
        </Part>

        <Part id="interview" title="Interview day" intro="A system design interview usually takes about 45 minutes. Use them like this, and say what you are thinking all the time.">
          <StepFlow steps={INTERVIEW_STEPS} />
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            <a href={mockUrl()} className={PRIMARY}>
              Try a mock interview <ArrowRight size={17} aria-hidden />
            </a>
            <p className="text-[15px] text-zinc-400">The same six parts, with a clock and a real question.</p>
          </div>
        </Part>
      </main>
    </div>
  );
}
