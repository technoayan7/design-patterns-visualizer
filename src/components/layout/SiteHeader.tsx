import { Map as MapIcon, MessageSquareQuote, Workflow } from "lucide-react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { SITE_NAME, practiceUrl, roadmapUrl } from "../../lib/site";
import { useTheme } from "../../lib/themeMode";
import { SearchButton } from "./SearchButton";
import { ThemePicker } from "./ThemePicker";

const LINKS = [
  { view: "roadmap", label: "Roadmap", href: roadmapUrl(), icon: MapIcon },
  { view: "practice", label: "Practice", href: practiceUrl(), icon: MessageSquareQuote },
] as const;

/** Top of every page that isn't a lesson. */
export function SiteHeader({ view }: { view?: "roadmap" | "practice" }) {
  const { theme, pick } = useTheme();
  const phone = useMediaQuery("(max-width: 639px)");
  return (
    <header className="mx-auto flex max-w-[1240px] items-center gap-1.5 px-4 py-4 sm:gap-2 sm:px-8">
      <a href="/" aria-label={`${SITE_NAME}: all lessons`} className="mr-auto flex items-center gap-3 rounded-lg text-zinc-200 hover:text-zinc-50">
        <Workflow size={20} aria-hidden />
        <span className="text-[15px] font-semibold text-zinc-50 max-md:hidden">{SITE_NAME}</span>
      </a>
      <nav aria-label="Main" className="flex">
        {LINKS.map(({ view: id, label, href, icon: Icon }) => (
          <a
            key={id}
            href={href}
            aria-current={view === id ? "page" : undefined}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[14px] sm:px-3 ${view === id ? "font-semibold text-zinc-50" : "text-zinc-300 hover:text-zinc-50"}`}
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
