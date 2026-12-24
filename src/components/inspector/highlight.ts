import type { Lang } from "../../patterns/types";

export type TokenKind = "keyword" | "type" | "fn" | "string" | "number" | "comment" | "punct" | "plain" | "prop";

export interface Token {
  kind: TokenKind;
  text: string;
}

const JAVA_KEYWORDS = [
  "abstract", "assert", "boolean", "break", "case", "catch", "class", "default", "double", "else",
  "extends", "false", "final", "for", "if", "implements", "import", "int", "interface", "long", "new",
  "null", "package", "private", "protected", "public", "return", "static", "super", "switch",
  "synchronized", "this", "throw", "throws", "true", "try", "var", "void", "volatile",
];

const CPP_KEYWORDS = [
  "auto", "bool", "break", "case", "class", "const", "default", "delete", "double", "else", "explicit",
  "false", "for", "if", "inline", "int", "namespace", "new", "nullptr", "operator", "override", "private",
  "protected", "public", "return", "static", "struct", "switch", "this", "throw", "true", "using",
  "virtual", "void", "std", "template", "typename", "noexcept",
];

const GO_KEYWORDS = [
  "any", "bool", "break", "byte", "case", "chan", "const", "default", "defer", "else", "error", "false",
  "float64", "for", "func", "go", "if", "import", "int", "interface", "map", "nil", "package", "range",
  "return", "select", "string", "struct", "switch", "true", "type", "var",
];

const PYTHON_KEYWORDS = [
  "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del", "elif", "else",
  "except", "False", "finally", "for", "from", "global", "if", "import", "in", "is", "lambda", "None",
  "nonlocal", "not", "or", "pass", "raise", "return", "self", "True", "try", "while", "with", "yield",
];

const RUST_KEYWORDS = [
  "as", "async", "await", "bool", "break", "const", "continue", "crate", "dyn", "else", "enum", "false",
  "fn", "for", "if", "impl", "in", "let", "loop", "match", "mod", "move", "mut", "pub", "ref", "return",
  "self", "Self", "static", "struct", "super", "trait", "true", "type", "use", "where", "while", "u8",
  "u32", "u64", "usize", "i32", "i64", "f64", "str",
];

const NGINX_KEYWORDS = [
  "http", "upstream", "server", "location", "listen", "proxy_pass", "proxy_next_upstream",
  "proxy_connect_timeout", "least_conn", "ip_hash", "max_fails", "fail_timeout", "backup", "weight",
];

const REDIS_KEYWORDS = [
  "GET", "SET", "DEL", "EX", "PX", "NX", "EXPIRE", "TTL", "INCR", "HGET", "HSET", "MGET", "INFO",
  "INCRBY", "HINCRBY", "ZADD", "ZRANGE", "GEOADD", "GEOSEARCH", "CONFIG", "maxmemory", "policy", "nil", "OK",
];

/** The tokenizer splits on "-", so CLI names and flags are matched word by word. */
const KAFKA_KEYWORDS = ["kafka", "topics", "console", "producer", "consumer", "groups", "create", "describe", "topic", "group", "partitions"];

const DOCKERFILE_KEYWORDS = ["FROM", "RUN", "COPY", "ADD", "WORKDIR", "ENV", "EXPOSE", "CMD", "ENTRYPOINT", "ARG", "USER", "AS", "HEALTHCHECK"];

const YAML_KEYWORDS = [
  "apiVersion", "kind", "metadata", "spec", "replicas", "selector", "template", "containers", "image", "ports",
  "resources", "limits", "requests", "strategy", "livenessProbe", "readinessProbe", "true", "false",
];

const SHELL_KEYWORDS = ["kubectl", "docker", "curl", "get", "apply", "describe", "logs", "rollout", "scale", "build", "run", "push", "echo"];

const SQL_KEYWORDS = [
  "SELECT", "FROM", "WHERE", "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE", "CREATE", "TABLE", "INDEX",
  "PRIMARY", "KEY", "UNIQUE", "BEGIN", "COMMIT", "ROLLBACK", "AND", "OR", "NOT", "NULL", "ON", "CONFLICT", "DO", "NOTHING",
];

const HCL_KEYWORDS = ["terraform", "provider", "resource", "data", "module", "variable", "output", "locals", "backend", "required_providers", "for_each", "count", "depends_on", "lifecycle", "true", "false"];

const PROMQL_KEYWORDS = ["sum", "avg", "max", "min", "count", "topk", "by", "without", "on", "and", "or", "unless", "offset", "bool"];

const GRAPHQL_KEYWORDS = ["query", "mutation", "subscription", "type", "input", "enum", "interface", "fragment", "on", "schema", "true", "false", "null"];

/** The parts of a conversation with a model. */
const PROMPT_KEYWORDS = ["SYSTEM", "USER", "ASSISTANT", "TOOL", "DOCUMENT", "EXAMPLE"];

const KEYWORDS: Record<Lang, Set<string>> = {
  dockerfile: new Set(DOCKERFILE_KEYWORDS),
  yaml: new Set(YAML_KEYWORDS),
  shell: new Set(SHELL_KEYWORDS),
  sql: new Set(SQL_KEYWORDS),
  hcl: new Set(HCL_KEYWORDS),
  promql: new Set(PROMQL_KEYWORDS),
  graphql: new Set(GRAPHQL_KEYWORDS),
  prompt: new Set(PROMPT_KEYWORDS),
  nginx: new Set(NGINX_KEYWORDS),
  redis: new Set(REDIS_KEYWORDS),
  kafka: new Set(KAFKA_KEYWORDS),
  python: new Set(PYTHON_KEYWORDS),
  rust: new Set(RUST_KEYWORDS),
  java: new Set(JAVA_KEYWORDS),
  cpp: new Set(CPP_KEYWORDS),
  go: new Set(GO_KEYWORDS),
};

// Numbers take any letters or underscores stuck to them (100_000, 256mb, 10ms), so no character is skipped.
const TOKEN_BODY =
  String.raw`(R"\(.*?\)"|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\`(?:[^\`\\]|\\.)*\`)|(\d[\w]*(?:\.\d+)?)|([A-Za-z_$][\w$]*)|(\s+)|([^\sA-Za-z_$\d])`;
/** C-family comments start with `//`, SQL with `--`, Python and config / shell tabs with `#`. */
const TOKEN_RE: Record<"slash" | "hash" | "dash", RegExp> = {
  dash: new RegExp(String.raw`(--.*$)|` + TOKEN_BODY, "g"),
  slash: new RegExp(String.raw`(\/\/.*$)|` + TOKEN_BODY, "g"),
  hash: new RegExp(String.raw`(#.*$)|` + TOKEN_BODY, "g"),
};

/** Tiny single-line tokenizer: good enough for curated snippets, zero dependencies. */
export function tokenize(line: string, lang: Lang): Token[] {
  const tokens: Token[] = [];
  const keywords = KEYWORDS[lang];
  const style = lang === "sql" ? "dash" : lang === "java" || lang === "cpp" || lang === "go" || lang === "rust" ? "slash" : "hash";
  const re = TOKEN_RE[style];
  let match: RegExpExecArray | null;
  re.lastIndex = 0;
  while ((match = re.exec(line))) {
    const [text, comment, str, num, ident, space] = match;
    if (comment) tokens.push({ kind: "comment", text });
    else if (str) tokens.push({ kind: "string", text });
    else if (num) tokens.push({ kind: "number", text });
    else if (ident) {
      const nextChar = line[re.lastIndex];
      const prevChar = line[match.index - 1];
      if (keywords.has(ident)) tokens.push({ kind: "keyword", text });
      else if (/^[A-Z]/.test(ident)) tokens.push({ kind: "type", text });
      else if (nextChar === "(") tokens.push({ kind: "fn", text });
      else if (prevChar === "." || (prevChar === ">" && line[match.index - 2] === "-")) tokens.push({ kind: "prop", text });
      else tokens.push({ kind: "plain", text });
    } else if (space) tokens.push({ kind: "plain", text });
    else if (text === "@" && /^[A-Z]/.test(line.slice(re.lastIndex))) tokens.push({ kind: "keyword", text });
    else tokens.push({ kind: "punct", text });
  }
  return tokens;
}

export const TOKEN_CLASS: Record<TokenKind, string> = {
  keyword: "text-violet-400 light:text-violet-700",
  type: "text-amber-200 light:text-amber-700",
  fn: "text-sky-300 light:text-sky-700",
  string: "text-emerald-300 light:text-emerald-700",
  number: "text-orange-300 light:text-orange-700",
  comment: "text-zinc-500 italic",
  punct: "text-zinc-500",
  plain: "text-zinc-300",
  prop: "text-zinc-200",
};
