import { parseCode } from "./code";
import { buildRefactor } from "./refactor";
import { ALL_PATTERN_IDS, LANGS, type CodeSource, type PatternConfig, type PatternDefinition, type PatternSnippets, type SimStep } from "./types";

/** Snippets are teaching material: short enough to read in one glance, including the demo `main`. */
export const MAX_LINES = { code: 40, anti: 28 } as const;

/** Every config the pattern's controls can reach on their own, plus the default. */
export function configVariants(def: PatternDefinition): PatternConfig[] {
  const variants: PatternConfig[] = [def.defaultConfig];
  for (const control of def.controls) {
    if (control.type === "toggle") {
      variants.push({ ...def.defaultConfig, [control.key]: !def.defaultConfig[control.key] });
    } else if (control.type === "select") {
      for (const option of control.options) variants.push({ ...def.defaultConfig, [control.key]: option.value });
    } else if (control.type === "append") {
      const base = def.defaultConfig[control.key];
      const list = Array.isArray(base) ? base : [];
      variants.push({ ...def.defaultConfig, [control.key]: [...list, control.value].slice(-control.max) });
    } else if (control.type === "reset") {
      variants.push({ ...def.defaultConfig, [control.key]: control.to });
    }
  }
  return variants;
}

function checkSteps(label: string, steps: SimStep[], code: CodeSource, errors: string[]) {
  if (steps.length === 0) errors.push(`${label}: build() returned no steps`);
  const parsed = Object.fromEntries(LANGS.map((l) => [l, parseCode(code[l] ?? "")]));
  steps.forEach((step, i) => {
    const at = `${label} step ${i + 1} "${step.title}"`;
    const ids = new Set(step.nodes.map((n) => n.id));
    for (const lang of LANGS) {
      if (!(step.codeTag in parsed[lang].tags)) errors.push(`${at}: tag «${step.codeTag}» missing in ${lang}`);
    }
    for (const id of step.active) if (!ids.has(id)) errors.push(`${at}: active node "${id}" not on stage`);
    for (const e of step.edges) {
      if (!ids.has(e.source) || !ids.has(e.target)) errors.push(`${at}: edge "${e.id}" dangles`);
    }
    if (step.packet && !step.edges.some((e) => e.id === step.packet?.edgeId)) {
      errors.push(`${at}: packet on unknown edge "${step.packet.edgeId}"`);
    }
    if (!step.narrative.trim()) errors.push(`${at}: empty narrative`);
  });
}

/** Returns human-readable problems; empty means the pattern is consistent. */
export function validatePattern(def: PatternDefinition, snippets: PatternSnippets): string[] {
  const errors: string[] = [];
  for (const [kind, code] of [["code", snippets.code], ["anti", snippets.anti]] as const) {
    for (const lang of LANGS) {
      const src = code[lang] ?? "";
      if (!src.trim()) errors.push(`${kind}.${lang}: empty snippet`);
      const size = parseCode(src).lines.filter((l) => l.trim()).length;
      const limit = kind === "code" ? MAX_LINES.code : MAX_LINES.anti;
      if (size > limit) errors.push(`${kind}.${lang}: ${size} non-empty lines (limit ${limit}) — keep only what the pattern needs`);
      parseCode(src).lines.forEach((line, i) => {
        if (line.includes("«")) errors.push(`${kind}.${lang} line ${i + 1}: malformed «tag» marker`);
      });
    }
  }
  for (const config of configVariants(def)) {
    const tag = JSON.stringify(config);
    checkSteps(`${def.id} ${tag}`, def.build(config), snippets.code, errors);
    checkSteps(`${def.id} anti ${tag}`, def.anti.build(config), snippets.anti, errors);
  }
  // Guide: present, non-trivial, related ids real.
  if (!def.guide) errors.push(`${def.id}: missing guide`);
  else {
    if (def.guide.useWhen.length < 2) errors.push(`${def.id}: guide.useWhen needs at least 2 bullets`);
    if (def.guide.avoidWhen.length < 2) errors.push(`${def.id}: guide.avoidWhen needs at least 2 bullets`);
    if (def.guide.related.length < 2) errors.push(`${def.id}: guide.related needs at least 2 entries`);
    for (const r of def.guide.related) {
      if (!(ALL_PATTERN_IDS as readonly string[]).includes(r.id)) errors.push(`${def.id}: guide.related "${r.id}" is not a pattern id`);
      if (r.id === def.id) errors.push(`${def.id}: guide.related points at itself`);
    }
  }
  // Refactor walkthrough: ids resolve, tags exist in the pattern code in every language.
  if (!def.refactor?.length) errors.push(`${def.id}: missing refactor moves`);
  else {
    const problems: string[] = [];
    const steps = buildRefactor(def, def.defaultConfig, problems);
    errors.push(...problems.map((p) => `${def.id} ${p}`));
    checkSteps(`${def.id} refactor`, steps, snippets.code, errors);
  }
  return [...new Set(errors)];
}
