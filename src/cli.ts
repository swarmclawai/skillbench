#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { Command } from "commander";
import { listSkillBench, renderReport, runSkillBench } from "./runner.js";

const VERSION = "0.1.0";
const OK = 0;
const USER_ERROR = 1;
const INTERNAL_ERROR = 2;

interface Flags {
  json?: boolean;
  quiet?: boolean;
  cwd?: string;
}

main();

function main(): void {
  if (process.argv.includes("--help-agents")) {
    process.stdout.write(JSON.stringify(agentCatalog(), null, 2) + "\n");
    process.exit(OK);
  }
  buildProgram().parseAsync(process.argv).catch((err) => exitInternal(err, {}));
}

function buildProgram(): Command {
  const program = new Command();
  program
    .name("skillbench")
    .description("Standalone skill test runner.")
    .version(VERSION)
    .option("--json", "emit one-line machine-readable JSON on stdout")
    .option("--quiet", "suppress progress logs on stderr")
    .option("--cwd <path>", "working directory for relative paths");

  program.command("init")
    .description("print or write a sample suite")
    .option("--write", "write skillbench.demo.skillbench.ts")
    .option("--out <path>", "output path", "skillbench.demo.skillbench.ts")
    .action((_opts, cmd) => {
      const flags = mergeFlags(cmd);
      const opts = cmd.opts() as { write?: boolean; out: string };
      const sample = sampleSuite();
      if (opts.write) {
        const outPath = path.resolve(resolveCwd(flags), opts.out);
        fs.writeFileSync(outPath, sample);
        if (flags.json) successJson({ path: outPath });
        else process.stdout.write(`wrote ${outPath}\n`);
      } else if (flags.json) successJson({ content: sample });
      else process.stdout.write(sample);
      process.exit(OK);
    });

  program.command("list")
    .description("list suites and cases")
    .argument("[path]", "suite file or directory", ".")
    .action(async (target: string, _opts, cmd) => {
      const flags = mergeFlags(cmd);
      const result = await listSkillBench({ root: path.resolve(resolveCwd(flags), target) });
      if (flags.json) successJson(result);
      else process.stdout.write(result.suites.map((suite) => `${suite.name} ${suite.path}\n${suite.cases.map((name) => `  ${name}`).join("\n")}`).join("\n"));
      process.exit(result.errors.length > 0 ? USER_ERROR : OK);
    });

  program.command("run")
    .description("run skillbench suites")
    .argument("[path]", "suite file or directory", ".")
    .action(async (target: string, _opts, cmd) => {
      const flags = mergeFlags(cmd);
      const result = await runSkillBench({ root: path.resolve(resolveCwd(flags), target) });
      if (flags.json) successJson(result);
      else process.stdout.write(`${result.ok ? "PASS" : "FAIL"} ${result.cases.length} case(s)\nreport ${result.reportPath}\n`);
      process.exit(result.ok ? OK : USER_ERROR);
    });

  program.command("report")
    .description("render a Markdown report from the latest run")
    .argument("[path]", "report JSON path or project directory", ".")
    .option("--out <path>", "Markdown file to write")
    .action((target: string, _opts, cmd) => {
      const flags = mergeFlags(cmd);
      const opts = cmd.opts() as { out?: string };
      const input = resolveReportPath(resolveCwd(flags), target);
      if (!fs.existsSync(input)) return exitUser("E_REPORT_NOT_FOUND", `no report found at ${input}`, flags);
      const result = JSON.parse(fs.readFileSync(input, "utf8"));
      const markdown = renderReport(result);
      if (opts.out) {
        const outPath = path.resolve(resolveCwd(flags), opts.out);
        fs.writeFileSync(outPath, markdown);
        if (flags.json) successJson({ outPath });
        else process.stdout.write(`wrote ${outPath}\n`);
      } else if (flags.json) successJson({ markdown });
      else process.stdout.write(markdown);
      process.exit(OK);
    });

  program.command("help-agents")
    .description("print machine-readable command catalog")
    .action(() => {
      process.stdout.write(JSON.stringify(agentCatalog(), null, 2) + "\n");
      process.exit(OK);
    });

  return program;
}

function resolveReportPath(cwd: string, target: string): string {
  const resolved = path.resolve(cwd, target);
  if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) return resolved;
  return path.join(resolved, ".skillbench", "latest.json");
}

function sampleSuite(): string {
  return `import { defineSkillSuite, exitCode, fileContains } from "@swarmclawai/skillbench";

export default defineSkillSuite({
  name: "demo-skill",
  cases: [
    {
      name: "writes a note",
      workspace: {
        "agent.mjs": "import fs from 'node:fs'; fs.writeFileSync('note.md', fs.readFileSync('input.txt', 'utf8'))",
        "input.txt": "hello from SkillBench\\n"
      },
      command: ["node", "agent.mjs"],
      assertions: [exitCode(0), fileContains("note.md", "hello from SkillBench")]
    }
  ]
});
`;
}

function mergeFlags(cmd: Command): Flags {
  let current: Command | null = cmd;
  const merged: Record<string, unknown> = {};
  while (current) {
    Object.assign(merged, current.opts());
    current = current.parent;
  }
  return merged as Flags;
}

function resolveCwd(flags: Flags): string {
  return path.resolve(flags.cwd ?? process.cwd());
}

function successJson(data: unknown): void {
  process.stdout.write(JSON.stringify({ ok: true, data }) + "\n");
}

function exitUser(code: string, message: string, flags: Flags): void {
  if (flags.json) process.stdout.write(JSON.stringify({ ok: false, error: { code, message } }) + "\n");
  else process.stderr.write(`${code}: ${message}\n`);
  process.exit(USER_ERROR);
}

function exitInternal(err: unknown, flags: Flags): void {
  const message = err instanceof Error ? err.message : String(err);
  if (flags.json) process.stdout.write(JSON.stringify({ ok: false, error: { code: "E_INTERNAL", message } }) + "\n");
  else process.stderr.write(`E_INTERNAL: ${message}\n`);
  process.exit(INTERNAL_ERROR);
}

function agentCatalog(): unknown {
  return {
    name: "skillbench",
    version: VERSION,
    package: "@swarmclawai/skillbench",
    exitCodes: { ok: 0, userError: 1, internalError: 2 },
    jsonEnvelope: { success: { ok: true, data: {} }, failure: { ok: false, error: { code: "E_CODE", message: "message" } } },
    commands: [
      { name: "init", flags: ["--write", "--out", "--json"], returns: "sample suite" },
      { name: "run", args: ["path"], returns: "RunResult" },
      { name: "list", args: ["path"], returns: "suite list" },
      { name: "report", args: ["path"], flags: ["--out"], returns: "Markdown report" }
    ]
  };
}
