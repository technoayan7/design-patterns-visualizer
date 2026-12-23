import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { drawUrl, mockUrl, practiceUrl } from "../../lib/site";
import { LEVEL_META, TONE_COLOR, ink, withAlpha } from "../../lib/theme";
import { Comet } from "../night/Comet";
import { Night } from "../night/Night";

const LEVEL = LEVEL_META.beginner;

const Question = () => (
  <div className="w-full max-w-[270px] rounded-xl border border-zinc-700 bg-zinc-900 p-3.5">
    <p className="text-[12.5px] font-medium" style={{ color: ink(LEVEL.color) }}>
      {LEVEL.label}
    </p>
    <p className="mt-1 text-[14px] font-semibold leading-snug text-zinc-100">What happens to users when one server crashes?</p>
    <p className="mt-3 flex gap-2 text-[12.5px] font-medium">
      <span className="rounded-lg bg-zinc-100 px-2.5 py-1 text-zinc-950">I knew it</span>
      <span className="rounded-lg border border-zinc-700 px-2.5 py-1 text-zinc-300">Ask me again</span>
    </p>
  </div>
);

/** The six parts of a mock interview, in minutes and with their colours. The fourth one is running. */
const PARTS: Array<[number, string]> = [[5, "#0ea5e9"], [5, "#14b8a6"], [10, "#8b5cf6"], [15, "#ec4899"], [5, "#f97316"], [5, "#10b981"]];
const Clock = () => (
  <div className="w-full max-w-[270px]">
    <p className="text-[40px] font-semibold leading-none tracking-tight tabular-nums text-zinc-50">9:24</p>
    <p className="mt-2 text-[14px] text-zinc-400">left to go deeper</p>
    <div className="mt-4 flex gap-1.5">
      {PARTS.map(([minutes, color], i) => (
        <span key={i} className="h-2 rounded-full bg-zinc-700" style={{ flex: minutes }}>
          <span className="block h-full rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}`, width: i < 3 ? "100%" : i === 3 ? "38%" : 0 }} />
        </span>
      ))}
    </div>
  </div>
);

const BOXES = [
  { x: 4, y: 48, name: "App", color: TONE_COLOR.success },
  { x: 100, y: 48, name: "Cache", color: TONE_COLOR.success },
  { x: 196, y: 48, name: "Database", color: TONE_COLOR.danger, missing: true },
];
const Drawing = () => (
  <svg viewBox="0 36 280 88" className="w-full max-w-[290px]">
    <path d="M80 68H100" strokeWidth={9} strokeOpacity={0.2} stroke={TONE_COLOR.success} />
    <path d="M80 68H100" strokeWidth={2} stroke={TONE_COLOR.success} />
    <Comet d="M80 68H100" color={TONE_COLOR.success} seconds={1.8} size={0.7} tail={0.6} />
    <path d="M176 68H196" strokeWidth={2} strokeDasharray="4 4" stroke={TONE_COLOR.danger} />
    {BOXES.map((b) => (
      <g key={b.name}>
        <rect x={b.x} y={b.y} width={76} height={40} rx={10} strokeWidth={2} stroke={b.color} strokeDasharray={b.missing ? "5 4" : undefined} style={{ fill: withAlpha(b.color, b.missing ? 0.08 : 0.16) }} />
        <text x={b.x + 38} y={b.y + 25} textAnchor="middle" fontSize={13} fontWeight={600} style={{ fill: "var(--color-zinc-100)" }}>
          {b.name}
        </text>
      </g>
    ))}
    <text x={234} y={112} textAnchor="middle" fontSize={12.5} style={{ fill: ink(TONE_COLOR.danger) }}>
      you forgot this
    </text>
  </svg>
);

const WAYS: Array<{ title: string; text: string; href: string; picture: ReactNode }> = [
  { title: "Answer real questions", text: "One at a time, at your level. The ones you miss come back the next day.", href: practiceUrl(), picture: <Question /> },
  { title: "Take a mock interview", text: "One design question, 45 minutes, six parts. The clock tells you when to move on.", href: mockUrl(), picture: <Clock /> },
  { title: "Draw it, then defend it", text: "Build the diagram from memory. We run it, break it, and ask: what happens now?", href: drawUrl(), picture: <Drawing /> },
];

/** The three ways to practise, each with a small picture of its page. */
export function PracticeWays() {
  return (
    <ul className="mt-6 grid gap-4 md:grid-cols-3">
      {WAYS.map((way) => (
        <li key={way.title}>
          <a href={way.href} className="group block h-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60 transition-colors hover:border-zinc-600">
            <Night stars aria-hidden className="grid h-[176px] place-items-center px-5">
              {way.picture}
            </Night>
            <div className="px-5 py-4">
              <span className="flex items-center justify-between gap-3 text-[16px] font-semibold text-zinc-100">
                {way.title}
                <ArrowRight size={18} aria-hidden className="shrink-0 text-zinc-500 transition-transform group-hover:translate-x-1 group-hover:text-zinc-100" />
              </span>
              <span className="mt-1 block text-[14.5px] leading-relaxed text-zinc-400">{way.text}</span>
            </div>
          </a>
        </li>
      ))}
    </ul>
  );
}
