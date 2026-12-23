import { useEffect, type ReactNode } from "react";
import { SITE_NAME, drawUrl, mockUrl, practiceUrl } from "../../lib/site";
import { SiteHeader } from "../layout/SiteHeader";

const WAYS = [
  { id: "questions", label: "Questions", href: practiceUrl() },
  { id: "mock", label: "Mock interview", href: mockUrl() },
  { id: "draw", label: "Draw it", href: drawUrl() },
] as const;

/** Header, tabs and title shared by the three ways to practise. */
export function PracticePage({ way, title, intro, wide, children }: { way: (typeof WAYS)[number]["id"]; title: string; intro: string; wide?: boolean; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · ${SITE_NAME}`;
  }, [title]);
  return (
    <div className="min-h-full bg-[var(--canvas)] text-zinc-300">
      <SiteHeader view="practice" />
      <main className={`mx-auto px-5 pb-20 pt-4 sm:px-8 sm:pt-6 ${wide ? "max-w-[1240px]" : "max-w-[860px]"}`}>
        <nav aria-label="Ways to practise" className="mb-7 flex gap-5 border-b border-zinc-800 sm:gap-7">
          {WAYS.map((w) => (
            <a
              key={w.id}
              href={w.href}
              aria-current={w.id === way ? "page" : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 py-2.5 text-[14.5px] transition-colors ${w.id === way ? "border-zinc-100 font-semibold text-zinc-50" : "border-transparent text-zinc-400 hover:text-zinc-100"}`}
            >
              {w.label}
            </a>
          ))}
        </nav>
        <h1 className="text-balance text-[34px] font-semibold leading-[1.1] tracking-tight text-zinc-50 sm:text-[44px]">{title}</h1>
        <p className="mt-3 max-w-[62ch] text-[17px] leading-relaxed text-zinc-400">{intro}</p>
        {children}
      </main>
    </div>
  );
}
