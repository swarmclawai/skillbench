import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fileContains, renderReport, runSkillBench } from "../src/index.js";

describe("skillbench", () => {
  it("runs a suite in an isolated workspace", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "skillbench-"));
    fs.writeFileSync(path.join(tmp, "demo.skillbench.js"), `
      import { defineSkillSuite, exitCode, fileContains } from "${path.resolve("src/index.ts")}";
      export default defineSkillSuite({
        name: "demo",
        cases: [{
          name: "writes",
          workspace: { "agent.mjs": "import fs from 'node:fs'; fs.writeFileSync('out.txt', 'hello')"},
          command: ["node", "agent.mjs"],
          assertions: [exitCode(0), fileContains("out.txt", "hello")]
        }]
      });
    `);

    const result = await runSkillBench({ root: tmp });
    expect(result.ok).toBe(true);
    expect(result.cases).toHaveLength(1);
    expect(fs.existsSync(result.reportPath!)).toBe(true);
  });

  it("supports standalone file assertions", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "skillbench-"));
    fs.writeFileSync(path.join(tmp, "x.txt"), "abc");
    const result = await fileContains("x.txt", "abc")({
      suite: { kind: "skillbench-suite", name: "s", cases: [] },
      testCase: { name: "c" },
      workspace: tmp,
      stdout: "",
      stderr: "",
      exitCode: 0
    });
    expect(result.ok).toBe(true);
  });

  it("renders reports", () => {
    const markdown = renderReport({
      ok: true,
      startedAt: "2026-01-01T00:00:00.000Z",
      endedAt: "2026-01-01T00:00:00.001Z",
      durationMs: 1,
      suites: 1,
      cases: [],
      errors: []
    });
    expect(markdown).toContain("SkillBench Report");
  });
});
