import { useMemo, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { useProgress } from "../../lib/progress";
import { chargedTwiceUrl, mapUrl, zoomUrl } from "../../lib/site";
import { CATEGORY_META, withAlpha } from "../../lib/theme";
import { LESSONS } from "../../patterns/catalog";
import { LINKS, layoutMap } from "../map/layout";

const CYAN = CATEGORY_META.caseStudies.color;
const BLUE = CATEGORY_META.behavioral.color;
const CARD = "var(--color-zinc-900)";

/** One box of the system, opened: what's inside it, and then its code. */
const ZoomPicture = () => (
  <svg viewBox="0 0 420 210" className="h-full w-full">
    {/* The beams from a small thing to the same thing, bigger. */}
    <path d="M100 82L158 28V182L100 116Z" fill={withAlpha(CYAN, 0.16)} />
    <path d="M250 88L292 40V170L250 122Z" fill={withAlpha(BLUE, 0.18)} />
    {[[14, 40], [56, 82], [14, 140], [62, 150]].map(([x, y], i) => (
      <g key={i}>
        <rect x={x} y={y} width={i === 1 ? 44 : 36} height={i === 1 ? 34 : 24} rx={7} strokeWidth={2} stroke={i === 1 ? CYAN : "var(--color-zinc-600)"} style={{ fill: CARD }} />
        {i !== 1 && <path d={["M50 60L64 80", "", "M42 138L62 118", "M80 148L78 118"][i]} strokeWidth={1.6} stroke="var(--color-zinc-600)" fill="none" />}
      </g>
    ))}
    <rect x={158} y={28} width={112} height={154} rx={14} strokeWidth={2} stroke={CYAN} style={{ fill: CARD }} />
    <path d="M214 62V88M214 122V148" strokeWidth={2} stroke={BLUE} />
    {[["Created", 40], ["Pending", 88], ["Succeeded", 148]].map(([name, y], i) => (
      <g key={name}>
        <rect x={178} y={Number(y)} width={72} height={i === 1 ? 34 : 24} rx={8} strokeWidth={i === 1 ? 2.5 : 1.5} stroke={i === 1 ? BLUE : "var(--color-zinc-600)"} style={{ fill: i === 1 ? withAlpha(BLUE, 0.18) : CARD }} />
        <text x={214} y={Number(y) + (i === 1 ? 21 : 16)} textAnchor="middle" fontSize={12} fontWeight={600} style={{ fill: "var(--color-zinc-100)" }}>
          {name}
        </text>
      </g>
    ))}
    <rect x={292} y={40} width={118} height={130} rx={12} strokeWidth={2} stroke={BLUE} style={{ fill: CARD }} />
    {[[0, 58, BLUE], [12, 74, "#a78bfa"], [12, 50, "#34d399"], [24, 60, "#a1a1aa"], [0, 40, BLUE], [12, 66, "#a78bfa"], [24, 44, "#34d399"]].map(([x, width, color], i) => (
      <rect key={i} x={306 + Number(x)} y={56 + i * 15} width={Number(width)} height={6} rx={3} fill={String(color)} opacity={0.85} />
    ))}
  </svg>
);

/** The real map, with the reader's own lights on. */
function MapPicture() {
  const { done } = useProgress();
  const { width, height, at } = useMemo(() => layoutMap(12), []);
  return (
    <svg viewBox={`-20 -10 ${width + 40} ${height + 30}`} className="h-full w-full">
      {LINKS.map(([a, b]) => (
        <path key={`${a}-${b}`} d={`M${at[a].x} ${at[a].y}L${at[b].x} ${at[b].y}`} strokeWidth={2} stroke="var(--color-zinc-600)" opacity={0.35} />
      ))}
      {LESSONS.map(({ id, category }) => {
        const { color } = CATEGORY_META[category];
        const lit = done.has(id);
        return (
          <g key={id}>
            {lit && <circle cx={at[id].x} cy={at[id].y} r={44} fill={withAlpha(color, 0.25)} />}
            <circle cx={at[id].x} cy={at[id].y} r={lit ? 24 : 17} strokeWidth={5} stroke={color} style={{ fill: lit ? color : `color-mix(in oklab, ${color} 25%, var(--color-zinc-900))` }} />
          </g>
        );
      })}
    </svg>
  );
}

const CARDS: Array<{ title: string; text: string; href: string; picture: ReactNode; /** A photo that fills a card of the full width. */ wide?: boolean }> = [
  {
    title: "Charged twice: a 3D story",
    text: "Asha pays once, but the bank takes the money two times. Guess what happens, find the problem, fix it, and explain it like in an interview.",
    href: chargedTwiceUrl(),
    picture: <img src="/stories/charged-twice.jpg" alt="" loading="lazy" className="size-full object-cover" />,
    wide: true,
  },
  { title: "Fly inside a payment system", text: "Start with the whole system. Go into one box, and then into its code. See where each idea is really used.", href: zoomUrl(), picture: <ZoomPicture /> },
  { title: "Your map of software design", text: "Every lesson is a light on one big map. It goes on when you learn it, and fades when it's time to look again.", href: mapUrl(), picture: <MapPicture /> },
];

/** The pages that show how the lessons belong together. */
export const BigPicture = () => (
  <ul className="mt-6 grid gap-4 lg:grid-cols-2">
    {CARDS.map(({ title, text, href, picture, wide }) => (
      <li key={href} className={wide ? "lg:col-span-2" : ""}>
        <a href={href} className="group block h-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60 transition-colors hover:border-zinc-600">
          <span aria-hidden className={`block overflow-hidden border-b border-zinc-800 bg-[var(--canvas)] ${wide ? "h-[230px] sm:h-[400px]" : "h-[210px] px-4 py-4 sm:h-[260px]"}`}>
            <span className="block h-full transition-transform duration-500 group-hover:scale-[1.06]">{picture}</span>
          </span>
          <span className="flex items-center justify-between gap-3 px-5 pt-4 text-[18px] font-semibold text-zinc-100">
            {title}
            <ArrowRight size={18} aria-hidden className="shrink-0 text-zinc-500 transition-transform group-hover:translate-x-1 group-hover:text-zinc-100" />
          </span>
          <span className="mt-1 block px-5 pb-4 text-[15px] leading-relaxed text-zinc-400">{text}</span>
        </a>
      </li>
    ))}
  </ul>
);
