import { Suspense, lazy, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { PATHS, getPath, lessonsOf, nextLesson } from "../../lib/paths";
import { useProgress } from "../../lib/progress";
import { REPO_URL, lessonUrl, roadmapUrl } from "../../lib/site";
import { CATEGORY_META, TRACK_META, withAlpha } from "../../lib/theme";
import { loadLesson } from "../../patterns";
import { CATEGORIES, LESSONS, lessonInfo } from "../../patterns/catalog";
import { TRACKS, type LessonInfo, type PatternId, type Track } from "../../patterns/types";
import { CourseCards } from "../courses/CourseCards";
import { MiniPreview } from "../layout/MiniPreview";
import { SiteHeader } from "../layout/SiteHeader";
import { PRIMARY, SECONDARY } from "../layout/buttons";
import { BigPicture } from "./BigPicture";
import { PracticeWays } from "./PracticeWays";

/** The playing lesson needs the diagram library, so it arrives after the page itself. Without it, the rest of the page still works. */
const LiveLesson = lazy(async () => {
  try {
    const [{ LiveLesson: Live }, lesson] = await Promise.all([import("./LiveLesson"), loadLesson("loadBalancer")]);
    return { default: () => <Live lesson={lesson} /> };
  } catch {
    return { default: LiveLessonMissing };
  }
});

const LiveLessonMissing = () => (
  <p className="grid h-full place-items-center rounded-3xl border border-zinc-800 px-8 text-center text-[15px] text-zinc-400">
    The animation didn't load. Check your internet connection, then reload the page.
  </p>
);

/** One from each part of the site: easy to follow, and asked about in many interviews. */
const START_WITH: PatternId[] = ["openWebsite", "observer", "cacheAside", "llm", "raceCondition", "urlShortener"];

const HOW_IT_WORKS: Array<[string, string]> = [
  ["Step through it", "Play, pause and go back. Each step says what just happened and why it matters."],
  ["Break it", "Crash a server, lose a reply or make a link go viral, and watch what changes."],
  ["Compare it", "See the same problem without the pattern, then fix it one move at a time."],
  ["Read the code", "Short, complete programs. The line that's running is highlighted as you go."],
];

const TRACK_INTRO: Record<Track, string> = {
  lld: "The SOLID principles, the classic design patterns, a few for distributed systems, and threads, each told with an everyday example. Code in Java, C++, Go, Python and Rust. Each lesson has an interview card.",
  hld: "How the internet works, then load balancers, caches, queues and databases under live traffic, then case studies that combine them. Each lesson has an interview card.",
  ai: "How a model reads, answers and remembers, then what you build around it: search in your own documents, agents, tools and safety. Each lesson has an interview card.",
  infra: "From a container to a service on the internet: Docker, Kubernetes, Terraform, releases without downtime, and dashboards that tell you what's wrong. Each lesson has an interview card.",
};

const lessonsIn = (track: Track) => LESSONS.filter((l) => CATEGORY_META[l.category].track === track);

/** The main button: the first lesson or, for readers who come back, the one they left or the next one on their path. */
function StartOrContinue() {
  const { done, last, path } = useProgress();
  const unfinished = last && last.step < last.total && !done.has(last.id) ? last : null;
  const id = unfinished?.id ?? (done.size > 0 ? nextLesson(getPath(path ?? "all"), done, last?.id) : null);
  if (!id) {
    const first = lessonsOf(getPath(path ?? "all"))[0];
    return (
      <div className="mt-8 flex flex-wrap gap-3">
        <a href={lessonUrl(first)} className={`${PRIMARY} group !px-5 !py-3.5 !text-[16px]`}>
          Start your first lesson <ArrowRight size={18} aria-hidden className="transition-transform group-hover:translate-x-1" />
        </a>
        <a href="#lld" className={`${SECONDARY} !px-5 !py-3.5 !text-[16px]`}>
          See all {LESSONS.length} lessons
        </a>
      </div>
    );
  }
  return (
    <a href={lessonUrl(id, unfinished?.step)} className="group mt-8 flex max-w-[440px] items-center gap-4 rounded-2xl bg-zinc-100 px-5 py-3.5 text-zinc-950 transition-colors hover:bg-zinc-50">
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">
          {unfinished ? "Continue" : "Next"}: {lessonInfo(id).name}
        </span>
        <span className="block text-[14px]">
          {unfinished && `Step ${unfinished.step} of ${unfinished.total}`}
          {unfinished && done.size > 0 && " · "}
          {done.size > 0 && `${done.size} of ${LESSONS.length} lessons done`}
        </span>
      </span>
      <ArrowRight size={19} aria-hidden className="shrink-0 transition-transform group-hover:translate-x-1" />
    </a>
  );
}

/** Moves the small diagram while the card is pointed at or focused. */
function useHover() {
  const [active, setActive] = useState(false);
  const on = () => setActive(true);
  const off = () => setActive(false);
  return { active, handlers: { onPointerEnter: on, onPointerLeave: off, onFocus: on, onBlur: off } };
}

const DoneMark = () => <Check size={16} className="shrink-0 text-emerald-400 light:text-emerald-600" aria-label="Done" />;

const nightGlow = (color: string) => `radial-gradient(circle at 50% 50%, ${withAlpha(color, 0.28)}, transparent 75%)`;

/** A large card with the diagram on top. */
function BigLessonLink({ lesson, isDone }: { lesson: LessonInfo; isDone: boolean }) {
  const { active, handlers } = useHover();
  const { color, label } = CATEGORY_META[lesson.category];
  return (
    <a href={lessonUrl(lesson.id)} {...handlers} className="flex h-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60 transition-colors hover:border-zinc-600 sm:flex-col">
      <span data-theme="night" className="night grid shrink-0 place-items-center px-2.5 py-5" style={{ backgroundImage: nightGlow(color) }}>
        <MiniPreview preview={lesson.preview} color={color} active={active} tinted className="h-[56px] w-[92px] sm:h-[104px] sm:w-[174px]" />
      </span>
      <span className="min-w-0 self-center px-4 py-3.5 sm:self-auto sm:px-5 sm:py-4">
        <span className="flex items-center gap-1.5 text-[16px] font-semibold text-zinc-100">
          {lesson.name}
          {isDone && <DoneMark />}
        </span>
        <span className="mt-1 block text-[14.5px] leading-snug text-zinc-400">{lesson.tagline}</span>
        <span className="mt-3 flex items-center gap-2 text-[13px] max-sm:hidden text-zinc-400">
          <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />
          {label}
        </span>
      </span>
    </a>
  );
}

function LessonLink({ lesson, isDone }: { lesson: LessonInfo; isDone: boolean }) {
  const { active, handlers } = useHover();
  const { color } = CATEGORY_META[lesson.category];
  return (
    <a href={lessonUrl(lesson.id)} {...handlers} className="flex items-stretch overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/60 transition-colors hover:border-zinc-600">
      <span className="min-w-0 flex-1 self-center py-3 pl-4 pr-3">
        <span className="flex items-center gap-1.5 text-[14.5px] font-medium text-zinc-100">
          {lesson.name}
          {isDone && <DoneMark />}
        </span>
        <span className="mt-0.5 block text-[13px] leading-snug text-zinc-400">{lesson.tagline}</span>
      </span>
      <span data-theme="night" className="night grid shrink-0 place-items-center px-3" style={{ backgroundImage: nightGlow(color) }}>
        <MiniPreview preview={lesson.preview} color={color} active={active} tinted />
      </span>
    </a>
  );
}

const SECTION_TITLE = "text-[26px] font-semibold tracking-tight text-zinc-50";

export function Home() {
  const { done } = useProgress();

  return (
    <div className="min-h-full bg-[var(--canvas)] text-zinc-300">
      <SiteHeader />

      <main className="mx-auto max-w-[1240px] px-5 pb-20 sm:px-8">
        <section className="grid items-center gap-x-12 gap-y-10 pb-14 pt-6 lg:grid-cols-[5fr_7fr] lg:pt-8">
          <div>
            <h1 className="text-balance text-[40px] font-semibold leading-[1.06] tracking-tight text-zinc-50 sm:text-[56px] lg:text-[48px] xl:text-[56px]">Watch software design work</h1>
            <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-zinc-400 sm:text-[18px]">
              {LESSONS.length} animated lessons on design patterns, system design, AI and the cloud. Step through each one, break it, and read the code behind it.
            </p>
            <StartOrContinue />
            <p className="mt-5 text-[14.5px] text-zinc-400">Free and open source. No account needed.</p>
          </div>
          {/* Its height never depends on the lesson, so nothing jumps when that arrives. */}
          <div className="h-[560px] min-w-0 max-sm:-mx-2 sm:h-[620px] lg:h-[clamp(500px,calc(100dvh-130px),620px)]">
            <Suspense fallback={<div className="h-full rounded-3xl border border-zinc-800 bg-zinc-900/50" />}>
              <LiveLesson />
            </Suspense>
          </div>
        </section>

        <section aria-labelledby="big-picture" className="border-t border-zinc-800 py-12">
          <h2 id="big-picture" className={SECTION_TITLE}>
            See how it all fits together
          </h2>
          <BigPicture />
        </section>

        <section aria-labelledby="goals" className="border-t border-zinc-800 py-12">
          <h2 id="goals" className={SECTION_TITLE}>
            What is your goal?
          </h2>
          <p className="mt-2 text-[15px] text-zinc-400">Each goal gives you a roadmap: which lessons to do, and in what order.</p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PATHS.map((path) => (
              <li key={path.id} className="last:sm:max-lg:col-span-2">
                <a href={roadmapUrl(path.id)} className="group flex h-full items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 px-4 py-3.5 transition-colors hover:border-zinc-600 lg:flex-col lg:items-start lg:p-5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15.5px] font-semibold leading-snug text-zinc-100">{path.name}</span>
                    <span className="mt-1 block text-[14px] text-zinc-400">
                      <span className="lg:block">{path.time}</span>
                      <span className="lg:hidden"> · </span>
                      <span className="lg:block">{lessonsOf(path).length} lessons</span>
                    </span>
                  </span>
                  <ArrowRight size={18} aria-hidden className="shrink-0 text-zinc-500 transition-transform group-hover:translate-x-1 group-hover:text-zinc-100" />
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="courses" className="border-t border-zinc-800 py-12">
          <h2 id="courses" className={SECTION_TITLE}>
            Learn a tool, one short topic at a time
          </h2>
          <p className="mt-2 max-w-[68ch] text-[15px] leading-relaxed text-zinc-400">For your first weeks at work: the main points, the part people mix up, and a small diagram where it helps.</p>
          <CourseCards />
        </section>

        <section aria-labelledby="start-with" className="border-t border-zinc-800 py-12">
          <h2 id="start-with" className={SECTION_TITLE}>
            Or start with one of these
          </h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            {START_WITH.map((id) => (
              <li key={id}>
                <BigLessonLink lesson={lessonInfo(id)} isDone={done.has(id)} />
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="how" className="border-t border-zinc-800 py-12">
          <h2 id="how" className={SECTION_TITLE}>
            How a lesson works
          </h2>
          <div className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map(([title, text]) => (
              <div key={title}>
                <h3 className="text-[15.5px] font-semibold text-zinc-100">{title}</h3>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-zinc-400">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="practise" className="border-t border-zinc-800 py-12">
          <h2 id="practise" className={SECTION_TITLE}>
            Three ways to practise
          </h2>
          <PracticeWays />
        </section>

        {TRACKS.map((track) => (
          <section key={track} id={track} className="scroll-mt-2 border-t border-zinc-800 py-12">
            <h2 className={SECTION_TITLE}>
              {TRACK_META[track].label} <span className="font-normal text-zinc-500">{lessonsIn(track).length} lessons</span>
            </h2>
            <p className="mt-2 max-w-[68ch] text-[15px] leading-relaxed text-zinc-400">{TRACK_INTRO[track]}</p>
            {CATEGORIES.filter((c) => CATEGORY_META[c].track === track).map((category) => (
              <div key={category} className="mt-8">
                <h3 className="flex items-center gap-2 text-[14px] font-medium text-zinc-300">
                  <span className="size-2 rounded-full" style={{ background: CATEGORY_META[category].color }} aria-hidden />
                  {CATEGORY_META[category].label}
                </h3>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {LESSONS.filter((l) => l.category === category).map((l) => (
                    <LessonLink key={l.id} lesson={l} isDone={done.has(l.id)} />
                  ))}
                </div>
              </div>
            ))}
          </section>
        ))}
      </main>

      <footer className="border-t border-zinc-800">
        <p className="mx-auto max-w-[1240px] px-5 py-8 text-[14px] text-zinc-400 sm:px-8">
          Free and open source under the MIT license.{" "}
          <a href={`${REPO_URL}/blob/main/CONTRIBUTING.md`} className="text-zinc-200 underline underline-offset-4 hover:text-zinc-50">
            Add a lesson
          </a>{" "}
          or see the code on{" "}
          <a href={REPO_URL} className="text-zinc-200 underline underline-offset-4 hover:text-zinc-50">
            GitHub
          </a>
        </p>
      </footer>
    </div>
  );
}
