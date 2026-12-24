import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { LayoutGroup, motion } from "framer-motion";
import { Check, Code2, Copy } from "lucide-react";
import { SPRING, ink, withAlpha } from "../../lib/theme";
import { parseSource, type ParsedCode } from "../../patterns/code";
import type { CodeSource, Lang } from "../../patterns/types";
import { TOKEN_CLASS, tokenize } from "./highlight";

/** Height of a line, in pixels. */
const LINE = { usual: 20, large: 24 };
const TABS: Array<{ id: Lang; label: string; file: string }> = [
  { id: "java", label: "Java", file: ".java" },
  { id: "cpp", label: "C++", file: ".cpp" },
  { id: "go", label: "Go", file: ".go" },
  { id: "python", label: "Python", file: ".py" },
  { id: "rust", label: "Rust", file: ".rs" },
  { id: "nginx", label: "nginx.conf", file: ".conf" },
  { id: "redis", label: "redis-cli", file: ".redis" },
  { id: "kafka", label: "Kafka CLI", file: ".sh" },
  { id: "dockerfile", label: "Dockerfile", file: "" },
  { id: "yaml", label: "YAML", file: ".yaml" },
  { id: "shell", label: "Shell", file: ".sh" },
  { id: "sql", label: "SQL", file: ".sql" },
  { id: "hcl", label: "Terraform", file: ".tf" },
  { id: "promql", label: "PromQL", file: ".promql" },
  { id: "graphql", label: "GraphQL", file: ".graphql" },
  { id: "prompt", label: "Prompt", file: ".txt" },
];
const EMPTY: ParsedCode = { lines: [], tags: {} };

/** A lesson shows only the tabs it ships (all five languages while the listing loads). */
function tabsFor(source: CodeSource | null) {
  return source ? TABS.filter((t) => source[t.id] !== undefined) : TABS.slice(0, 5);
}

/** The preferred tab if this lesson has it, else its first tab; the user's choice is kept for later lessons. */
function resolveLang(source: CodeSource | null, preferred: Lang): Lang {
  const tabs = tabsFor(source);
  return tabs.some((t) => t.id === preferred) ? preferred : (tabs[0]?.id ?? preferred);
}

interface Props {
  /** `null` while loading. */
  source: CodeSource | "failed" | null;
  codeTag: string;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  accent: string;
  fileName: string;
  /** Clicking a tagged line jumps to the step that executes it. */
  onSeekTag?: (tag: string) => void;
  /** Bigger letters, for the big view. */
  large?: boolean;
}

export function CodePanel({ source: loaded, codeTag, lang: preferred, onLangChange, accent, fileName, onSeekTag, large }: Props) {
  const lineH = large ? LINE.large : LINE.usual;
  const failed = loaded === "failed";
  const source = failed ? null : loaded;
  const all = source ? parseSource(source) : null;
  const tabs = tabsFor(source);
  const lang = resolveLang(source, preferred);
  const parsed = all ? all[lang] : EMPTY;
  const activeLine = parsed.tags[codeTag] ?? -1;
  const scrollRef = useRef<HTMLDivElement>(null);
  const tagByLine = useMemo(() => new Map(Object.entries(parsed.tags).map(([tag, line]) => [line, tag])), [parsed]);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(parsed.lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked (insecure context): nothing sensible to fall back to */
    }
  };
  const seekProps = (tag: string, i: number) => ({
    role: "button" as const,
    tabIndex: 0,
    "aria-label": `Line ${i + 1}: jump to the step that runs it`,
    // Mouse clicks shouldn't focus (focus would scroll the wide line horizontally); keyboard still can.
    onMouseDown: (e: MouseEvent) => e.preventDefault(),
    onClick: () => onSeekTag?.(tag),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      e.stopPropagation();
      onSeekTag?.(tag);
    },
  });
  const highlighted = useMemo(() => parsed.lines.map((line) => tokenize(line, lang)), [parsed, lang]);

  useEffect(() => {
    const el = scrollRef.current;
    // Re-centre whenever the line or the listing (language / pattern / mode) changes.
    if (!el || activeLine < 0 || parsed.lines.length === 0) return;
    const target = activeLine * lineH - el.clientHeight / 2 + lineH * 2;
    el.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
  }, [activeLine, parsed, lineH]);

  // A resized panel must still show the line that is running.
  const line = useRef({ index: activeLine, height: lineH });
  useEffect(() => {
    line.current = { index: activeLine, height: lineH };
  }, [activeLine, lineH]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let height = el.clientHeight;
    const observer = new ResizeObserver(() => {
      if (el.clientHeight === height) return;
      height = el.clientHeight;
      const { index, height: h } = line.current;
      const top = index * h;
      const seen = top >= el.scrollTop && top + h * 2 <= el.scrollTop + height;
      if (index >= 0 && !seen) el.scrollTo({ top: Math.max(0, top - height / 2 + h * 2) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const ext = TABS.find((l) => l.id === lang)?.file ?? "";

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-zinc-800/80 px-4 py-2.5">
        <div className="flex min-w-5 shrink-[20] items-center gap-2 text-[12px] text-zinc-400">
          <Code2 size={14} color={ink(accent)} className="shrink-0" />
          <span className="truncate font-mono text-zinc-300">
            {fileName}
            <span className="text-zinc-500">{ext}</span>
          </span>
        </div>
        <div className="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          onClick={copy}
          disabled={!source}
          aria-label={copied ? "Copied" : "Copy code"}
          title="Copy code"
          className="grid size-7 shrink-0 place-items-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-40"
        >
          {copied ? <Check size={13} color={ink(accent)} /> : <Copy size={13} />}
        </button>
        <LayoutGroup id="lang-tabs">
          <div className="scroll-none flex min-w-0 overflow-x-auto rounded-lg bg-zinc-950/70 p-0.5" role="tablist" aria-label="Language">
            {tabs.map((l) => (
              <button
                key={l.id}
                type="button"
                role="tab"
                aria-selected={lang === l.id}
                onClick={() => onLangChange(l.id)}
                className="relative z-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors"
                style={{ color: lang === l.id ? "var(--color-zinc-50)" : "var(--color-zinc-500)" }}
              >
                {lang === l.id && (
                  <motion.span layoutId="langTab" transition={SPRING} className="absolute inset-0 -z-10 rounded-md bg-zinc-800" />
                )}
                {l.label}
              </button>
            ))}
          </div>
        </LayoutGroup>
        </div>
      </header>

      <div ref={scrollRef} data-arrow-scroll className="scroll-thin relative min-h-0 flex-1 overflow-auto py-2">
        {failed && <p className="px-4 py-2 text-[14px] text-zinc-400">The code didn't load. Check your internet connection, then reload the page.</p>}
        {!source && !failed && (
          <div className="space-y-2 px-4 py-2" aria-label="Loading code">
            {[72, 54, 88, 40, 66, 58].map((w, i) => (
              <div key={i} className="h-3 animate-pulse rounded bg-zinc-800/70" style={{ width: `${w}%` }} />
            ))}
          </div>
        )}
        <LayoutGroup id="code-lines">
          <motion.div
            key={lang}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className={`min-w-max font-mono [tab-size:4] ${large ? "text-[14px]" : "text-[11.5px]"}`}
          >
            {highlighted.map((tokens, i) => {
              const active = i === activeLine;
              const tag = tagByLine.get(i);
              const seekable = !!(tag && onSeekTag);
              return (
                <div
                  key={i}
                  className={`relative flex pr-4 ${seekable ? "group/line cursor-pointer" : ""}`}
                  style={{ height: lineH, lineHeight: `${lineH}px` }}
                  {...(seekable ? seekProps(tag as string, i) : {})}
                  title={seekable && !active ? "Jump to the step that runs this line" : undefined}
                >
                  {seekable && !active && <span className="absolute inset-0 bg-zinc-800/0 transition-colors group-hover/line:bg-zinc-800/40" />}
                  {active && (
                    <motion.div
                      layoutId="activeCodeLine"
                      transition={SPRING}
                      className="absolute inset-0"
                      style={{
                        background: `linear-gradient(90deg, ${withAlpha(accent, 0.22)}, ${withAlpha(accent, 0.06)} 70%, transparent)`,
                        boxShadow: `inset 2px 0 0 ${accent}`,
                      }}
                    />
                  )}
                  <span
                    className="relative w-11 shrink-0 select-none pr-3 text-right tabular-nums"
                    style={{ color: active ? ink(accent) : "var(--color-zinc-600)" }}
                  >
                    {i + 1}
                  </span>
                  <span className="relative whitespace-pre">
                    {tokens.map((t, j) => (
                      <span key={j} className={TOKEN_CLASS[t.kind]}>
                        {t.text}
                      </span>
                    ))}
                  </span>
                </div>
              );
            })}
          </motion.div>
        </LayoutGroup>
      </div>
    </section>
  );
}
