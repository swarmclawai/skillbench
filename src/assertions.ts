import fs from "node:fs";
import path from "node:path";
import type { SkillAssertion } from "./types.js";

export function exitCode(expected: number): SkillAssertion {
  return (context) => ({
    ok: context.exitCode === expected,
    name: `exitCode(${expected})`,
    message: context.exitCode === expected ? undefined : `expected ${expected}, received ${context.exitCode}`
  });
}

export function outputContains(expected: string): SkillAssertion {
  return (context) => {
    const ok = `${context.stdout}\n${context.stderr}`.includes(expected);
    return { ok, name: `outputContains(${JSON.stringify(expected)})`, message: ok ? undefined : "output did not contain expected text" };
  };
}

export function fileExists(filePath: string): SkillAssertion {
  return (context) => {
    const fullPath = path.join(context.workspace, filePath);
    const ok = fs.existsSync(fullPath);
    return { ok, name: `fileExists(${JSON.stringify(filePath)})`, message: ok ? undefined : "file was not created" };
  };
}

export function fileContains(filePath: string, expected: string): SkillAssertion {
  return (context) => {
    const fullPath = path.join(context.workspace, filePath);
    const ok = fs.existsSync(fullPath) && fs.readFileSync(fullPath, "utf8").includes(expected);
    return { ok, name: `fileContains(${JSON.stringify(filePath)})`, message: ok ? undefined : "file did not contain expected text" };
  };
}
