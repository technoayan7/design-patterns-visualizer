import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { PATHS, getPath, lessonsOf, nextLesson } from "../../lib/paths";
import { useProgress } from "../../lib/progress";
import { REPO_URL, lessonUrl, roadmapUrl } from "../../lib/site";
import { CATEGORY_META, TRACK_META } from "../../lib/theme";
import { CATEGORIES, LESSONS, lessonInfo } from "../../patterns/catalog";
import { TRACKS, type LessonInfo, type Track } from "../../patterns/types";
import { MiniPreview } from "../layout/MiniPreview";
import { SiteHeader } from "../layout/SiteHeader";
import { GrowingSystem } from "./GrowingSystem";

const HOW_IT_WORKS: Array<[string, string]> = [
  ["Step through it", "Play, pause and go back. Each step says what just happened and why it matters."],
  ["Break it", "Crash a server, lose a reply or make a link go viral, and watch what changes."],
  ["Compare it", "See the same problem without the pattern, then fix it one move at a time."],
  ["Read the code", "Short, complete programs. The line that's running is highlighted as you go."],
];

const TRACK_INTRO: Record<Track, string> = {
  lld: "The SOLID principles, the classic design patterns and a few for distributed systems, each told with an everyday example. Code in Java, C++, Go, Python and Rust. Each lesson has an interview card.",
  hld: "Load balancers, caches, queues and databases under live traffic, then case studies that combine them. Each lesson has an interview card.",
  infra: "What Docker and Kubernetes do with your containers, drawn as layers, nodes and pods. Each lesson has an interview card.",
};

const lessonsIn = (track: Track) => LESSONS.filter((l) => CATEGORY_META[l.category].track === track);

/** For readers who come back: the lesson they left, or the next one on their path. */
function Continue() {
  const { done, last, path } = useProgress();
  const unfinished = last && last.step < last.total && !done.has(last.id) ? last : null;
  const id = unfinished?.id ?? (done.size > 0 ? nextLesson(getPath(path ?? "all"), done, last?.id) : null);
  if (!id) return null;
  return (
    <a href={lessonUrl(id, unfinished?.step)} className="group mt-7 flex items-center gap-4 rounded-2xl bg-zinc-100 px-5 py-3.5 text-zinc-950 transition-colors hover:bg-zinc-50">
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

function LessonLink({ lesson, isDone }: { lesson: LessonInfo; isDone: boolean }) {
  const [active, setActive] = useState(false);
  return (
    <a
      href={lessonUrl(lesson.id)}
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 py-2.5 pl-4 pr-3 transition-colors hover:border-zinc-600"
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[14.5px] font-medium text-zinc-100">
          {lesson.name}
          {isDone && <Check size={15} className="shrink-0 text-emerald-400 light:text-emerald-600" aria-label="Done" />}
        </span>
        <span className="mt-0.5 block text-[13px] leading-snug text-zinc-400">{lesson.tagline}</span>
      </span>
      <MiniPreview preview={lesson.preview} color={CATEGORY_META[lesson.category].color} active={active} />
    </a>
  );
}

export function Home() {
  const { done } = useProgress();

  return (
    <div className="min-h-full bg-[var(--canvas)] text-zinc-300">
      <SiteHeader />

      <main className="mx-auto max-w-[1240px] px-5 pb-20 sm:px-8">
        <section className="grid items-center gap-12 pb-16 pt-8 lg:grid-cols-[5fr_6fr] lg:pt-14">
          <div>
            <h1 className="text-balance text-[38px] font-semibold leading-[1.08] tracking-tight text-zinc-50 sm:text-[52px]">Watch software design work</h1>
            <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-zinc-400">
              {LESSONS.length} animated lessons on design patterns, system design and Kubernetes. Step through each one, break it, and read the code behind it.
            </p>
            <Continue />
            <h2 className="mt-9 text-[14px] font-medium text-zinc-400">What is your goal?</h2>
            <ul className="mt-3 divide-y divide-zinc-800 border-y border-zinc-800">
              {PATHS.map((path) => (
                <li key={path.id}>
                  <a href={roadmapUrl(path.id)} className="group flex items-center gap-4 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium text-zinc-100">{path.name}</span>
                      <span className="block text-[14px] text-zinc-400">
                        {path.time} · {lessonsOf(path).length} lessons
                      </span>
                    </span>
                    <ArrowRight size={18} aria-hidden className="shrink-0 text-zinc-500 transition-transform group-hover:translate-x-1 group-hover:text-zinc-100" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          {/* The diagram's labels are unreadable on phones, where the lesson list matters more. */}
          <div className="hidden sm:block">
            <GrowingSystem />
          </div>
        </section>

        <section aria-label="How a lesson works" className="grid gap-x-10 gap-y-6 border-t border-zinc-800 py-10 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS.map(([title, text]) => (
            <div key={title}>
              <h2 className="text-[15px] font-semibold text-zinc-100">{title}</h2>
              <p className="mt-1.5 text-[14px] leading-relaxed text-zinc-400">{text}</p>
            </div>
          ))}
        </section>

        {TRACKS.map((track) => (
          <section key={track} id={track} className="border-t border-zinc-800 py-12">
            <h2 className="text-[26px] font-semibold tracking-tight text-zinc-50">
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
