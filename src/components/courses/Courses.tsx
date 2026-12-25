import { COURSES, topicsOf } from "../../courses/catalog";
import { SiteHeader } from "../layout/SiteHeader";
import { CourseCards } from "./CourseCards";

const TOPICS = COURSES.reduce((sum, c) => sum + topicsOf(c).length, 0);

export default function Courses() {
  return (
    <div className="min-h-full bg-[var(--canvas)] text-zinc-300">
      <SiteHeader view="courses" />
      <main className="mx-auto max-w-[1240px] px-5 pb-20 pt-4 sm:px-8 sm:pt-6">
        <h1 className="text-balance text-[34px] font-semibold leading-[1.1] tracking-tight text-zinc-50 sm:text-[44px]">Courses</h1>
        <p className="mt-3 max-w-[62ch] text-[17px] leading-relaxed text-zinc-400">
          The tools you meet in your first weeks as an engineer, in {TOPICS} short topics. Each one gives you the main points, the part people mix up, and a question to check yourself.
        </p>
        <CourseCards />
      </main>
    </div>
  );
}
