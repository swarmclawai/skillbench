export interface SkillSuite {
  kind: "skillbench-suite";
  name: string;
  skill?: {
    path?: string;
    flavor?: string;
  };
  cases: SkillCase[];
  sourcePath?: string;
}

export interface SkillCase {
  name: string;
  workspace?: Record<string, string>;
  command?: string[];
  assertions?: SkillAssertion[];
  timeoutMs?: number;
}

export interface AssertionContext {
  suite: SkillSuite;
  testCase: SkillCase;
  workspace: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
}

export interface AssertionResult {
  ok: boolean;
  name: string;
  message?: string;
}

export type SkillAssertion = (context: AssertionContext) => AssertionResult | Promise<AssertionResult>;

export interface LoadedSuite {
  path: string;
  suite: SkillSuite;
}

export interface LoadError {
  path: string;
  message: string;
}

export interface RunCaseResult {
  suite: string;
  case: string;
  ok: boolean;
  workspace: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
  assertions: AssertionResult[];
}

export interface RunResult {
  ok: boolean;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  suites: number;
  cases: RunCaseResult[];
  errors: LoadError[];
  reportPath?: string;
}
