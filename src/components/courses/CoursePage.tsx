import { useEffect, useState } from "react";
import { ArrowRight, Check, ChevronRight, CircleHelp, TriangleAlert } from "lucide-react";
import { COURSES, topicsOf } from "../../courses/catalog";
import type { CourseContent, CourseInfo, TopicContent, TopicInfo } from "../../courses/types";
import { splitTerms } from "../../lib/glossary";
import { courseUrl, coursesUrl, lessonUrl } from "../../lib/site";
import { ink, withAlpha } from "../../lib/theme";
import { setTopicDone, topicKey, useTopicsDone } from "../../lib/topics";
import { lessonInfo } from "../../patterns/catalog";
import { ICONS } from "../flow/icons";
import { explained, rich } from "../inspector/rich";
import { SiteHeader } from "../layout/SiteHeader";
import { CodeBlock } from "./CodeBlock";
import { TopicDiagram } from "./TopicDiagram";

/** The word list explains these two as AI words, but no course here is about AI. */
const AI_WORDS = splitTerms("embedding and temperature").flatMap((piece) => piece.entry ?? []);

interface TopicProps {
  course: CourseInfo;
  topic: TopicInfo;
  number: number;
  content: TopicContent;
  isDone: boolean;
}

function Topic({ course, topic, number, content, isDone }: TopicProps) {
  const { color } = course;
  const { points, mixup, compare, ask, code, diagram } = content;
  // A hard word is marked once in a topic, not in every line.
  const seen = new Set(AI_WORDS);
  const text = (t: string) => explained(t, color, seen);
  return (
    <article id={topic.id} aria-labelledby={`${topic.id}-name`} className="scroll-mt-6 border-t border-zinc-800 py-9">
      <div className="flex items-start gap-3">
        <h3 id={`${topic.id}-name`} className="min-w-0 flex-1 text-balance text-[22px] font-semibold leading-snug tracking-tight text-zinc-50">
          <span className="mr-2.5 font-normal tabular-nums" style={{ color: ink(color) }}>
            {number}
          </span>
          {topic.name}
        </h3>
        <button
          type="button"
          aria-pressed={isDone}
          onClick={() => setTopicDone(topicKey(course.id, topic.id), !isDone)}
          className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[13.5px] max-sm:py-2 sm:px-3 font-medium transition-colors ${isDone ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300 light:text-emerald-700" : "border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-zinc-50"}`}
        >
          <Check size={14} aria-hidden className={isDone ? "" : "opacity-40"} />
          <span className="max-sm:sr-only">{isDone ? "Done" : "I know this"}</span>
        </button>
      </div>

      <ul className="mt-4 max-w-[72ch] space-y-2.5 text-[16px] leading-relaxed text-zinc-300">
        {points.map((point) => (
          <li key={point} className="flex gap-3">
            <span aria-hidden className="mt-[0.68em] size-1.5 shrink-0 rounded-full" style={{ background: color }} />
            <span className="min-w-0">{text(point)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-5 space-y-4 empty:hidden">
        {diagram && <TopicDiagram draw={diagram} name={topic.name} accent={color} />}
        {compare && (
          <div className="scroll-thin overflow-x-auto rounded-2xl border border-zinc-800">
            <table className="w-full min-w-[440px] border-collapse text-left text-[14.5px] leading-relaxed">
              <thead>
                <tr className="bg-zinc-900/60">
                  <th scope="col" className="px-4 py-2.5">
                    <span className="sr-only">What</span>
                  </th>
                  {compare.heads.map((head) => (
                    <th key={head} scope="col" className="px-4 py-2.5 font-semibold text-zinc-100">
                      {text(head)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {compare.rows.map(([name, ...cells]) => (
                  <tr key={name} className="border-t border-zinc-800 align-top">
                    <th scope="row" className="px-4 py-2.5 font-medium text-zinc-400">
                      {text(name)}
                    </th>
                    {cells.map((cell, i) => (
                      <td key={i} className="px-4 py-2.5 text-zinc-300">
                        {text(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {code && <CodeBlock code={code} />}
        {mixup && (
          <div className="flex gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/8 px-4 py-3.5 text-[15px] leading-relaxed text-zinc-300">
            <TriangleAlert size={18} aria-hidden className="mt-1 shrink-0 text-amber-400 light:text-amber-600" />
            <p>
              <strong className="font-semibold text-zinc-100">Often confused. </strong>
              {text(mixup)}
            </p>
          </div>
        )}
        {ask && (
          <details className="group rounded-2xl border border-zinc-800 text-[15px] leading-relaxed">
            <summary className="flex cursor-pointer list-none items-start gap-3 rounded-2xl px-4 py-3.5 text-zinc-100 hover:bg-zinc-900/60 [&::-webkit-details-marker]:hidden">
              <CircleHelp size={18} aria-hidden className="mt-1 shrink-0 text-zinc-400" />
              <span className="min-w-0 flex-1 font-medium">{rich(ask.q, color)}</span>
              <ChevronRight size={17} aria-hidden className="mt-1 shrink-0 text-zinc-500 transition-transform group-open:rotate-90" />
            </summary>
            <p className="px-4 pb-4 pl-[46px] text-zinc-300">{text(ask.a)}</p>
          </details>
        )}
        {topic.lessons && (
          <p className="flex flex-wrap items-center gap-2 text-[14.5px] text-zinc-400">
            See it in a full lesson:
            {topic.lessons.map((id) => (
              <a key={id} href={lessonUrl(id)} className="group inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-1.5 font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-zinc-50">
                {lessonInfo(id).name}
                <ArrowRight size={14} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
              </a>
            ))}
          </p>
        )}
      </div>
    </article>
  );
}

/** The topic the reader is at: the one that crosses a line a bit below the top of the window. */
function useCurrentTopic(course: CourseInfo): string | null {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && setCurrent(e.target.id)), { rootMargin: "-18% 0px -80% 0px" });
    for (const { id } of topicsOf(course)) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [course]);
  return current;
}

function TopicList({ course, done, current }: { course: CourseInfo; done: ReadonlySet<string>; current: string | null }) {
  return (
    <ol className="space-y-5">
      {course.sections.map((section) => (
        <li key={section.name}>
          <p className="text-[13px] font-semibold text-zinc-200">{section.name}</p>
          <ol className="mt-1.5">
            {section.topics.map((topic) => (
              <li key={topic.id}>
                <a
                  href={`#${topic.id}`}
                  aria-current={current === topic.id ? "true" : undefined}
                  className={`flex items-start gap-2 rounded-lg px-2 py-1.5 text-[13.5px] leading-snug transition-colors ${current === topic.id ? "bg-zinc-800 text-zinc-50" : "text-zinc-400 hover:text-zinc-100"}`}
                >
                  <span className="min-w-0 flex-1">{topic.name}</span>
                  {done.has(topicKey(course.id, topic.id)) && <Check size={14} className="mt-0.5 shrink-0 text-emerald-400 light:text-emerald-600" aria-label="Done" />}
                </a>
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}

export function CoursePage({ course, content }: { course: CourseInfo; content: CourseContent }) {
  const done = useTopicsDone();
  const current = useCurrentTopic(course);
  const topics = topicsOf(course);
  const doneHere = topics.filter((t) => done.has(topicKey(course.id, t.id))).length;
  const Icon = ICONS[course.icon];
  const next = COURSES[COURSES.indexOf(course) + 1];

  // The topics arrive after the page, so the browser couldn't jump to the one in the address.
  useEffect(() => {
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  return (
    <div className="min-h-full bg-[var(--canvas)] text-zinc-300">
      <SiteHeader view="courses" />
      <main className="mx-auto max-w-[1240px] px-5 pb-20 pt-4 sm:px-8 sm:pt-6">
        <a href={coursesUrl()} className="text-[14.5px] text-zinc-400 underline-offset-4 hover:text-zinc-100 hover:underline">
          All courses
        </a>
        <div className="mt-4 flex items-start gap-4">
          <span className="mt-1 grid size-12 shrink-0 place-items-center rounded-2xl border max-sm:hidden" style={{ borderColor: withAlpha(course.color, 0.5), background: withAlpha(course.color, 0.12), color: ink(course.color) }}>
            <Icon size={24} aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-balance text-[34px] font-semibold leading-[1.1] tracking-tight text-zinc-50 sm:text-[44px]">{course.name}</h1>
            <p className="mt-3 max-w-[64ch] text-[17px] leading-relaxed text-zinc-400">{course.intro}</p>
            <p className="mt-3 text-[14.5px] text-zinc-400" aria-live="polite">
              {topics.length} topics{doneHere > 0 && `, ${doneHere} done`}
            </p>
          </div>
        </div>

        <div className="mt-8 gap-12 border-t border-zinc-800 pt-6 lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
          <nav aria-label="Topics" className="scroll-thin sticky top-4 max-h-[calc(100dvh-32px)] self-start overflow-y-auto pb-4 max-lg:hidden">
            <TopicList course={course} done={done} current={current} />
          </nav>
          <details className="mb-6 rounded-2xl border border-zinc-800 lg:hidden">
            <summary className="cursor-pointer px-4 py-3 text-[15px] font-medium text-zinc-100">All topics</summary>
            <nav aria-label="Topics" className="px-3 pb-4">
              <TopicList course={course} done={done} current={null} />
            </nav>
          </details>

          <div className="min-w-0 max-w-[820px]">
            {course.sections.map((section, i) => (
              <section key={section.name} aria-labelledby={`section-${i}`} className={i > 0 ? "mt-10" : ""}>
                <h2 id={`section-${i}`} className="pb-3 text-[15px] font-semibold" style={{ color: ink(course.color) }}>
                  {section.name}
                </h2>
                {section.topics.map((topic) => (
                  <Topic key={topic.id} course={course} topic={topic} number={topics.indexOf(topic) + 1} content={content[topic.id]} isDone={done.has(topicKey(course.id, topic.id))} />
                ))}
              </section>
            ))}
            {next && (
              <a href={courseUrl(next.id)} className="group mt-6 flex items-center gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 px-5 py-4 transition-colors hover:border-zinc-600">
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold text-zinc-100">Next course: {next.name}</span>
                  <span className="mt-0.5 block text-[14.5px] text-zinc-400">{next.tagline}</span>
                </span>
                <ArrowRight size={18} aria-hidden className="shrink-0 text-zinc-500 transition-transform group-hover:translate-x-1 group-hover:text-zinc-100" />
              </a>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
