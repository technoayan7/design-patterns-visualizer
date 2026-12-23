#!/usr/bin/env node
// Compiles and runs every code listing (pattern + anti-pattern) in each language.
// Usage: node scripts/run-snippets.mjs [patternId ... | zoom] [--lang=java,cpp,go,python,rust]
// Languages whose toolchain is missing are reported as skipped, not failed.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const langArg = args.find((a) => a.startsWith("--lang="));
const ids = args.filter((a) => !a.startsWith("--"));
const LANGS = langArg ? langArg.slice(7).split(",") : ["java", "cpp", "go", "python", "rust"];

const has = (cmd, flag = "--version") => spawnSync(cmd, [flag], { stdio: "ignore" }).status === 0;
const TOOLS = { java: has("javac", "-version"), cpp: has("g++"), go: has("go", "version"), python: has("python3"), rust: has("rustc") };
const TIMEOUT = 20_000;

function run(cmd, argv, cwd) {
  const r = spawnSync(cmd, argv, { cwd, encoding: "utf8", timeout: TIMEOUT });
  if (r.error) return { ok: false, out: String(r.error) };
  return { ok: r.status === 0, out: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
}

function check(lang, source) {
  const dir = mkdtempSync(join(tmpdir(), `dpv-${lang}-`));
  try {
    if (lang === "java") {
      writeFileSync(join(dir, "Main.java"), source);
      const c = run("javac", ["-d", dir, "Main.java"], dir);
      if (!c.ok) return c;
      // Run whichever top-level class declares main().
      const lines = source.split("\n");
      const mainAt = lines.findIndex((l) => /static\s+void\s+main\s*\(/.test(l));
      const cls = lines.slice(0, mainAt + 1).reverse().map((l) => l.match(/^\s*(?:public\s+|final\s+)*class\s+(\w+)/)).find(Boolean)?.[1];
      if (!cls) return { ok: false, out: "no class with static void main()" };
      return run("java", ["-cp", dir, cls], dir);
    }
    if (lang === "cpp") {
      writeFileSync(join(dir, "main.cpp"), source);
      const c = run("g++", ["-std=c++17", "-Wall", "-o", "app", "main.cpp"], dir);
      return c.ok ? run(join(dir, "app"), [], dir) : c;
    }
    if (lang === "go") {
      writeFileSync(join(dir, "main.go"), source);
      return run("go", ["run", "main.go"], dir);
    }
    if (lang === "python") {
      writeFileSync(join(dir, "main.py"), source);
      return run("python3", ["-I", "main.py"], dir);
    }
    if (lang === "rust") {
      writeFileSync(join(dir, "main.rs"), source);
      const c = run("rustc", ["--edition=2021", "-o", "app", "main.rs"], dir);
      return c.ok ? run(join(dir, "app"), [], dir) : c;
    }
    return { ok: false, out: `unknown language ${lang}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const server = await createServer({ root, logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
let failed = 0;
const skipped = new Set();
try {
  const { PATTERNS } = await server.ssrLoadModule("/src/patterns/all.ts");
  const { parseCode } = await server.ssrLoadModule("/src/patterns/code.ts");
  const targets = [];
  for (const id of ids.length ? ids.filter((name) => name !== "zoom") : PATTERNS.map((p) => p.id)) {
    let def = PATTERNS.find((p) => p.id === id);
    if (!def) {
      const mod = await server.ssrLoadModule(`/src/patterns/${id}.ts`);
      def = Object.values(mod).find((v) => v && typeof v === "object" && typeof v.build === "function");
    }
    if (!def) throw new Error(`unknown pattern ${id}`);
    targets.push(def);
  }
  const listings = [];
  for (const def of targets) {
    const { code, anti } = (await def.snippets()).default;
    listings.push([`${def.id} code`, code], [`${def.id} anti`, anti]);
  }
  // The programs you find when you zoom into a system.
  const { paymentWorld } = await server.ssrLoadModule("/src/zoom/payment.ts");
  if (!ids.length || ids.includes("zoom")) for (const room of paymentWorld.rooms) listings.push([`zoom ${room.box}`, room.code]);
  for (const [name, set] of listings) {
    for (const lang of LANGS) {
      // System-design lessons only ship some languages (plus config/CLI tabs, which aren't run).
      if (set[lang] === undefined) continue;
      if (!TOOLS[lang]) {
        skipped.add(lang);
        continue;
      }
      const source = parseCode(set[lang] ?? "").lines.join("\n") + "\n";
      const r = check(lang, source);
      const tag = `${name}.${lang}`;
      if (r.ok) console.log(`✓ ${tag}${r.out ? `  → ${r.out.split("\n")[0].slice(0, 70)}` : ""}`);
      else {
        failed++;
        console.log(`✗ ${tag}\n${r.out.split("\n").slice(0, 12).map((l) => `     ${l}`).join("\n")}`);
      }
    }
  }
} finally {
  await server.close();
}
if (skipped.size) console.log(`(skipped, toolchain not installed: ${[...skipped].join(", ")})`);
console.log(failed ? `${failed} listing(s) failed` : "all listings compiled and ran");
process.exit(failed ? 1 : 0);
