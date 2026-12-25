import { Fragment, type ReactNode } from "react";
import { splitTerms, type GlossaryEntry } from "../../lib/glossary";
import { withAlpha } from "../../lib/theme";
import { Term } from "./Term";

/** Renders `inline code`, **bold** and *emphasis* inside narrative strings. */
export function rich(text: string, accent: string, plain: (text: string) => ReactNode = (t) => t): ReactNode {
  return text.split(/(`[^`]+`|\*\*(?:`[^`]+`|[^*`])+\*\*|\*[^*\s][^*]*\*)/g).map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded px-1 py-px font-mono text-[12.5px] [overflow-wrap:anywhere]"
          style={{ background: withAlpha(accent, 0.12), color: "var(--color-zinc-200)" }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-zinc-100">
          {rich(part.slice(2, -2), accent, plain)}
        </strong>
      );
    }
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) {
      return (
        <em key={i} className="italic text-zinc-200">
          {plain(part.slice(1, -1))}
        </em>
      );
    }
    return <Fragment key={i}>{plain(part)}</Fragment>;
  });
}

/** Like `rich`, and hard words show their meaning. Only the first use is marked; texts that share `seen` count as one. */
export function explained(text: string, accent: string, seen = new Set<GlossaryEntry>()): ReactNode {
  return rich(text, accent, (plain) =>
    splitTerms(plain).map(({ text: word, entry }, i) => {
      if (!entry || seen.has(entry)) return <Fragment key={i}>{word}</Fragment>;
      seen.add(entry);
      return <Term key={i} entry={entry} text={word} accent={accent} />;
    }),
  );
}
