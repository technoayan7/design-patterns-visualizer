import { useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { TopicContent } from "../../courses/types";
import { TOKEN_CLASS, tokenize } from "../inspector/highlight";

type Code = NonNullable<TopicContent["code"]>;

const LABEL: Partial<Record<Code["lang"], string>> = { go: "Go", java: "Java", python: "Python", sql: "SQL", yaml: "YAML", shell: "Terminal", kafka: "Terminal", redis: "redis-cli", dockerfile: "Dockerfile", promql: "PromQL", hcl: "Terraform" };

/** One short example. Long lines scroll inside it. */
export function CodeBlock({ code: { lang, text } }: { code: Code }) {
  const lines = useMemo(() => text.trim().split("\n").map((line) => (lang === "text" ? [{ kind: "plain" as const, text: line }] : tokenize(line, lang))), [text, lang]);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* blocked: the text can still be selected by hand */
    }
  };
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
      <div className="flex items-center justify-between border-b border-zinc-800 py-1.5 pl-4 pr-2 text-[13px] text-zinc-400">
        {LABEL[lang] ?? "Example"}
        <button type="button" onClick={() => void copy()} aria-label={copied ? "Copied" : "Copy the code"} className="grid size-8 place-items-center rounded-lg hover:bg-zinc-800 hover:text-zinc-100">
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </div>
      <pre className="scroll-thin m-0 overflow-x-auto px-4 py-3 font-mono text-[13px] leading-[1.65]">
        {lines.map((tokens, i) => (
          <div key={i} className="min-h-[1.65em]">
            {tokens.map((token, j) => (
              <span key={j} className={TOKEN_CLASS[token.kind]}>
                {token.text}
              </span>
            ))}
          </div>
        ))}
      </pre>
    </div>
  );
}
