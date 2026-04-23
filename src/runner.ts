import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadSuites } from "./discover.js";
import type { AssertionContext, RunCaseResult, RunResult, SkillCase, SkillSuite } from "./types.js";

export async function runSkillBench(options: { root?: string; outDir?: string } = {}): Promise<RunResult> {
  const started = new Date();
  const root = path.resolve(options.root ?? process.cwd());
  const loaded = await loadSuites(root);
  const cases: RunCaseResult[] = [];
  for (const loadedSuite of loaded.suites) {
    for (const testCase of loadedSuite.suite.cases) {
      cases.push(await runCase(loadedSuite.suite, testCase));
    }
  }
  const ended = new Date();
  const result: RunResult = {
    ok: loaded.errors.length === 0 && cases.every((testCase) => testCase.ok),
    startedAt: started.toISOString(),
    endedAt: ended.toISOString(),
    durationMs: ended.getTime() - started.getTime(),
    suites: loaded.suites.length,
    cases,
    errors: loaded.errors
  };
  const outDir = path.resolve(root, options.outDir ?? ".skillbench");
  fs.mkdirSync(outDir, { recursive: true });
  const reportPath = path.join(outDir, "latest.json");
  fs.writeFileSync(reportPath, JSON.stringify(result, null, 2) + "\n");
  return { ...result, reportPath };
}

export async function listSkillBench(options: { root?: string } = {}): Promise<{ suites: Array<{ name: string; path: string; cases: string[] }>; errors: unknown[] }> {
  const loaded = await loadSuites(path.resolve(options.root ?? process.cwd()));
  return {
    suites: loaded.suites.map((entry) => ({ name: entry.suite.name, path: entry.path, cases: entry.suite.cases.map((testCase) => testCase.name) })),
    errors: loaded.errors
  };
}

export function renderReport(result: RunResult): string {
  const lines = [
    "# SkillBench Report",
    "",
    `Status: ${result.ok ? "pass" : "fail"}`,
    `Suites: ${result.suites}`,
    `Cases: ${result.cases.length}`,
    `Duration: ${result.durationMs}ms`,
    "",
    "## Cases",
    ""
  ];
  for (const testCase of result.cases) {
    lines.push(`- ${testCase.ok ? "PASS" : "FAIL"} ${testCase.suite} / ${testCase.case} (${testCase.durationMs}ms)`);
    for (const assertion of testCase.assertions.filter((assertion) => !assertion.ok)) {
      lines.push(`  - ${assertion.name}: ${assertion.message ?? "failed"}`);
    }
  }
  if (result.errors.length > 0) {
    lines.push("", "## Load Errors", "");
    for (const error of result.errors) lines.push(`- ${JSON.stringify(error)}`);
  }
  return lines.join("\n") + "\n";
}

async function runCase(suite: SkillSuite, testCase: SkillCase): Promise<RunCaseResult> {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "skillbench-"));
  for (const [name, content] of Object.entries(testCase.workspace ?? {})) {
    const fullPath = path.join(workspace, name);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content);
  }
  const started = Date.now();
  const command = testCase.command ?? ["node", "-e", ""];
  const execution = await runCommand(command, workspace, testCase.timeoutMs ?? 30_000);
  const context: AssertionContext = {
    suite,
    testCase,
    workspace,
    stdout: execution.stdout,
    stderr: execution.stderr,
    exitCode: execution.exitCode
  };
  const assertions = [];
  for (const assertion of testCase.assertions ?? []) assertions.push(await assertion(context));
  if ((testCase.assertions ?? []).length === 0) {
    assertions.push({ ok: execution.exitCode === 0, name: "exitCode(0)", message: execution.exitCode === 0 ? undefined : `expected 0, received ${execution.exitCode}` });
  }
  return {
    suite: suite.name,
    case: testCase.name,
    ok: assertions.every((assertion) => assertion.ok),
    workspace,
    stdout: execution.stdout,
    stderr: execution.stderr,
    exitCode: execution.exitCode,
    durationMs: Date.now() - started,
    assertions
  };
}

function runCommand(command: string[], cwd: string, timeoutMs: number): Promise<{ stdout: string; stderr: string; exitCode: number | null }> {
  return new Promise((resolve) => {
    const child = spawn(command[0]!, command.slice(1), { cwd, env: process.env });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("exit", (exitCode) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode });
    });
  });
}
