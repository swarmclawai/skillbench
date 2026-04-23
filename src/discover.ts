import fs from "node:fs";
import path from "node:path";
import { createJiti } from "jiti";
import { isSkillSuite } from "./defineSkillSuite.js";
import type { LoadError, LoadedSuite, SkillSuite } from "./types.js";

const SUITE_PATTERN = /\.skillbench\.(ts|js|mts|mjs)$/;

export function discoverSuiteFiles(root: string): string[] {
  const resolved = path.resolve(root);
  if (!fs.existsSync(resolved)) return [];
  const stat = fs.statSync(resolved);
  if (stat.isFile()) return SUITE_PATTERN.test(resolved) ? [resolved] : [];
  const files: string[] = [];
  walk(resolved, files);
  return files.sort();
}

export async function loadSuites(root: string): Promise<{ suites: LoadedSuite[]; errors: LoadError[] }> {
  const files = discoverSuiteFiles(root);
  const jiti = createJiti(process.cwd(), { interopDefault: true, moduleCache: false });
  const suites: LoadedSuite[] = [];
  const errors: LoadError[] = [];
  for (const file of files) {
    try {
      const mod = (await jiti.import(file)) as Record<string, unknown>;
      const found = collectSuites(mod).map((suite) => ({ ...suite, sourcePath: file }));
      if (found.length === 0) {
        errors.push({ path: file, message: "no suite exported; use export default defineSkillSuite(...)" });
      }
      suites.push(...found.map((suite) => ({ path: file, suite })));
    } catch (err) {
      errors.push({ path: file, message: err instanceof Error ? err.message : String(err) });
    }
  }
  return { suites, errors };
}

function walk(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name === ".skillbench") continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(fullPath, out);
    else if (SUITE_PATTERN.test(entry.name)) out.push(fullPath);
  }
}

function collectSuites(mod: Record<string, unknown>): SkillSuite[] {
  const candidates = [mod.default, ...Object.keys(mod).filter((key) => key !== "default").map((key) => mod[key])];
  return candidates.filter(isSkillSuite);
}
