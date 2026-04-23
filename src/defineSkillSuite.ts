import type { SkillSuite } from "./types.js";

const suiteBrand = Symbol.for("swarmclaw.skillbench.suite");

export function defineSkillSuite(definition: Omit<SkillSuite, "kind">): SkillSuite {
  if (!definition.name || typeof definition.name !== "string") {
    throw new Error("defineSkillSuite: `name` is required");
  }
  if (!Array.isArray(definition.cases) || definition.cases.length === 0) {
    throw new Error("defineSkillSuite: `cases` must be a non-empty array");
  }
  const seen = new Set<string>();
  for (const testCase of definition.cases) {
    if (!testCase.name) throw new Error("defineSkillSuite: every case needs a name");
    if (seen.has(testCase.name)) throw new Error(`defineSkillSuite: duplicate case '${testCase.name}'`);
    seen.add(testCase.name);
  }
  return Object.assign({ kind: "skillbench-suite" as const, ...definition }, { [suiteBrand]: true });
}

export function isSkillSuite(value: unknown): value is SkillSuite {
  return Boolean(value && typeof value === "object" && (value as { kind?: unknown }).kind === "skillbench-suite");
}
