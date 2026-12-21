import { LANGS, type CodeSource, type Lang } from "./types";

export interface ParsedCode {
  lines: string[];
  /** tag → zero-based line index */
  tags: Record<string, number>;
}

const TAG_RE = /\s*«([\w-]+)»\s*$/;

/**
 * Source snippets annotate executable lines with a trailing `«tag»` marker.
 * Steps reference tags rather than raw line numbers so both languages stay in sync.
 */
export function parseCode(source: string): ParsedCode {
  const raw = source.replace(/^\n+|\s+$/g, "").split("\n");
  const tags: Record<string, number> = {};
  const lines = raw.map((line, index) => {
    const match = line.match(TAG_RE);
    if (!match) return line;
    tags[match[1]] = index;
    return line.replace(TAG_RE, "");
  });
  return { lines, tags };
}

const cache = new WeakMap<CodeSource, Record<Lang, ParsedCode>>();

export function parseSource(source: CodeSource): Record<Lang, ParsedCode> {
  const hit = cache.get(source);
  if (hit) return hit;
  const parsed = Object.fromEntries(LANGS.map((lang) => [lang, parseCode(source[lang] ?? "")])) as Record<Lang, ParsedCode>;
  cache.set(source, parsed);
  return parsed;
}
