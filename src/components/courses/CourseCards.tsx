import { COURSES, topicsOf } from "../../courses/catalog";
import { courseUrl } from "../../lib/site";
import { ink, withAlpha } from "../../lib/theme";
import { topicKey, useTopicsDone } from "../../lib/topics";
import { ICONS } from "../flow/icons";

/** All courses as cards, with how far the reader has come. */
export function CourseCards() {
  const done = useTopicsDone();
  return (
    <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {COURSES.map((course) => {
        const Icon = ICONS[course.icon];
        const topics = topicsOf(course);
        const known = topics.filter((t) => done.has(topicKey(course.id, t.id))).length;
        return (
          <li key={course.id}>
            <a href={courseUrl(course.id)} className="flex h-full items-start gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 transition-colors hover:border-zinc-600 sm:p-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border" style={{ borderColor: withAlpha(course.color, 0.45), background: withAlpha(course.color, 0.12), color: ink(course.color) }}>
                <Icon size={19} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16.5px] font-semibold text-zinc-100">{course.name}</span>
                <span className="mt-1 block text-[14.5px] leading-snug text-zinc-400">{course.tagline}</span>
                <span className="mt-3 block text-[13.5px] text-zinc-400">{known > 0 ? `${known} of ${topics.length} topics done` : `${topics.length} topics`}</span>
                {known > 0 && (
                  <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-zinc-800" aria-hidden>
                    <span className="block h-full rounded-full" style={{ width: `${(known / topics.length) * 100}%`, background: course.color }} />
                  </span>
                )}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
