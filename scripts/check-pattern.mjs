#!/usr/bin/env node
// Validates one or more patterns (or all, with no args) without running the full test suite.
// Usage: node scripts/check-pattern.mjs [patternId ...]
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const server = await createServer({ root, logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
let failed = false;
try {
  const { LESSONS } = await server.ssrLoadModule("/src/patterns/catalog.ts");
  const { loadLesson, loadSnippets, buildSteps } = await server.ssrLoadModule("/src/patterns/index.ts");
  const { validatePattern } = await server.ssrLoadModule("/src/patterns/validate.ts");
  const ids = process.argv.slice(2);
  // Only the lessons asked for are loaded, so a half-written neighbour does no harm.
  const targets = await Promise.all(LESSONS.filter((l) => !ids.length || ids.includes(l.id)).map((l) => loadLesson(l.id)));
  // Patterns not registered yet are loaded straight from src/patterns/<id>.ts (named export with .build).
  for (const id of ids.filter((x) => !LESSONS.some((l) => l.id === x))) {
    const mod = await server.ssrLoadModule(`/src/patterns/${id}.ts`);
    const def = Object.values(mod).find((v) => v && typeof v === "object" && typeof v.build === "function");
    if (!def) throw new Error(`src/patterns/${id}.ts has no exported PatternDefinition`);
    targets.push(def);
  }
  for (const p of targets) {
    const errors = validatePattern(p, await loadSnippets(p));
    buildSteps(p, p.defaultConfig, false);
    buildSteps(p, p.defaultConfig, true);
    if (errors.length) {
      failed = true;
      console.log(`✗ ${p.id} (${errors.length} problems)`);
      for (const e of errors.slice(0, 40)) console.log(`   ${e}`);
    } else console.log(`✓ ${p.id}`);
  }
} catch (err) {
  failed = true;
  console.error(err);
} finally {
  await server.close();
}
process.exit(failed ? 1 : 0);
