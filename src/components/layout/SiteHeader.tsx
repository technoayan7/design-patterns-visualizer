import { BookOpen, Map as MapIcon, MessageSquareQuote, Orbit, Workflow } from "lucide-react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { SITE_NAME, coursesUrl, mapUrl, practiceUrl, roadmapUrl } from "../../lib/site";
import { useTheme } from "../../lib/themeMode";
import { SearchButton } from "./SearchButton";
import { ThemePicker } from "./ThemePicker";

const LINKS = [
  { view: "courses", label: "Courses", href: coursesUrl(), icon: BookOpen },
  // Four links don't fit on a phone. The home page has a big picture of the map.
  { view: "map", label: "Map", href: mapUrl(), icon: Orbit, wide: true },
  { view: "roadmap", label: "Roadmap", href: roadmapUrl(), icon: MapIcon },
  { view: "practice", label: "Practice", href: practiceUrl(), icon: MessageSquareQuote },
] as const;

/** Top of every page that isn't a lesson. */
export function SiteHeader({ view, full }: { view?: "courses" | "map" | "roadmap" | "practice"; /** For pages that use the whole width. */ full?: boolean }) {
  const { theme, pick } = useTheme();
  const phone = useMediaQuery("(max-width: 639px)");
  return (
    <header className={`mx-auto flex w-full items-center gap-1.5 px-4 sm:gap-2 ${full ? "py-2.5 sm:px-5" : "max-w-[1240px] py-4 sm:px-8"}`}>
      <a href="/" aria-label={`${SITE_NAME}: all lessons`} className="mr-auto flex items-center gap-3 rounded-lg text-zinc-200 hover:text-zinc-50">
        <Workflow size={20} aria-hidden />
        <span className="text-[15px] font-semibold text-zinc-50 max-md:hidden">{SITE_NAME}</span>
      </a>
      <nav aria-label="Main" className="flex">
        {LINKS.map(({ view: id, label, href, icon: Icon, ...link }) => (
          <a
            key={id}
            href={href}
            aria-current={view === id ? "page" : undefined}
            className={`flex items-center gap-1.5 rounded-lg px-2 py-2 text-[14px] max-[374px]:px-1.5 sm:px-3 ${"wide" in link ? "max-sm:hidden" : ""} ${view === id ? "font-semibold text-zinc-50" : "text-zinc-300 hover:text-zinc-50"}`}
          >
            <Icon size={15} aria-hidden className="max-sm:hidden" />
            {label}
          </a>
        ))}
      </nav>
      <SearchButton look={phone ? "icon" : "field"} className={phone ? "" : "w-40"} />
      <ThemePicker theme={theme} onPick={pick} />
    </header>
  );
}
