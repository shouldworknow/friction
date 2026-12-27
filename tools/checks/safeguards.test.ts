import { readFileSync } from "node:fs";
import { assert, beforeAll, describe, expect, test, vi } from "vite-plus/test";
import { z } from "zod";
import { covered, runInWorkspace, sign, verifyWorkspace } from "./testing.ts";

// Let each subprocess report its own 15-second timeout first on cold CI workers. Tests run up to two.
vi.setConfig({ testTimeout: 35_000, hookTimeout: 35_000 });

test("verification accepts fully tested code", () => {
  const result = verifyWorkspace(covered);
  assert.strictEqual(result.status, 0, result.output);
});

test("verification fails if it can't tell what to run", () => {
  // This workspace lacks the script that chooses.
  const result = runInWorkspace(["run", "verify"], covered);
  expect(result.status).not.toBe(0);
});

describe("CI and local verification", () => {
  const { scripts } = z
    .object({
      scripts: z.object({ "verify:all": z.string(), "verify:without-stories": z.string() }),
    })
    .parse(JSON.parse(readFileSync("package.json", "utf8")));
  const workflow = readFileSync(".github/workflows/verify.yml", "utf8");

  test("CI runs every step of verification", () => {
    // CI runs the tests in shards, then checks their merged coverage.
    const steps = scripts["verify:all"]
      .replace(
        "vp test run --coverage",
        "vp test run --shard= && vp test run --merge-reports --coverage",
      )
      .split(" && ");
    expect(steps.filter((step) => !workflow.includes(step))).toEqual([]);
  });

  test("both leave out the same checks along with the stories", () => {
    const tests = /WITHOUT_STORIES: (.+)/u.exec(workflow)?.[1];
    const complexity = /CONFIG: .+'(--config=[^']+)'/u.exec(workflow)?.[1];
    expect(scripts["verify:without-stories"]).toBe(
      scripts["verify:all"]
        .replace("vp test run --coverage", `vp test run --coverage ${tests}`)
        .replace("check:complexity", `check:complexity ${complexity}`),
    );
  });
});

test("verification requires a reason for Fallow exceptions", () => {
  const result = verifyWorkspace({
    ...covered,
    "tools/sign.ts": `// fallow-ignore-next-line complexity\n${sign}`,
  });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("suppression is missing a reason");
  expect(result.output).toContain("tools/sign.ts");
});

test("a failing assertion fails verification even with full coverage", () => {
  const result = verifyWorkspace({
    ...covered,
    "tools/sign.ts": sign.replace(" : 1", " : 2"),
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("AssertionError");
  expect(result.output).toContain("tools/sign.test.ts");
});

test("verification reports formatting mistakes without fixing them", () => {
  const result = verifyWorkspace({ ...covered, "tools/sign.ts": sign.replace(" = ", "=") });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("Formatting issues found");
  expect(result.output).toContain("tools/sign.ts");
});

test("static checks accept safe reads, exhaustive switches and awaited promises", () => {
  const result = runInWorkspace(["check"], {
    "capabilities/analysis/record.ts": `export const first = (records: string[]): string => records[0] ?? "missing";
export const record: unknown = JSON.parse("{}");

export function label(state: "running" | "finished") {
  switch (state) {
    case "running":
      return "Running";
    case "finished":
      return "Finished";
  }
  return "Unknown";
}
`,
    "examples/harbor/save.ts": "await Promise.all([1].map((n) => Promise.resolve(n)));\n",
    "tools/path.ts": "export const path = process.cwd();\n",
  });

  assert.strictEqual(result.status, 0, result.output);
});

// Verification takes seconds, so these rules share one run.
describe("verification rejects", () => {
  let output = "";
  beforeAll(() => {
    const result = verifyWorkspace({
      ...covered,
      "capabilities/analysis/record.ts": `export const first = (records: string[]): string => records[0];
export const record = JSON.parse("{}");
export const title = () => document.title;

export function label(state: "running" | "finished") {
  switch (state) {
    case "running":
      return "Running";
  }
  return "Unknown";
}
`,
      "examples/harbor/save.ts": `Promise.resolve(1);
[1].forEach(async () => await Promise.resolve());
`,
      "tools/browser.ts": "export const browser = typeof window;\n",
    });
    assert.strictEqual(result.status, 1, result.output);
    ({ output } = result);
  });

  test.each([
    ["an array item that may be missing", "typescript(TS2322)"],
    ["parsed JSON with an unchecked type", "typescript(no-unsafe-assignment)"],
    ["a switch without every case", "typescript(switch-exhaustiveness-check)"],
    ["a promise nobody awaits", "typescript(no-floating-promises)"],
    ["an async callback where nothing awaits it", "typescript(no-misused-promises)"],
    ["document", "eslint(no-restricted-globals): Unexpected use of 'document'"],
    ["window", "eslint(no-restricted-globals): Unexpected use of 'window'"],
    ["browser types", "typescript(TS2304)"],
  ])("%s", (_, diagnostic) => {
    expect(output).toContain(diagnostic);
  });
});

describe("verification of a badly formatted test file still rejects", () => {
  let output = "";
  beforeAll(() => {
    const result = verifyWorkspace({
      "tools/example.test.ts": `import { expect, test } from "vite-plus/test";

const value: any=1;

test.only("focused", () => expect(value).toBe(1));
test.skip("skipped", () => expect(1).toBe(1));
test("conditional", () => {
  if (Date.now()) expect(1).toBe(1);
});
`,
    });
    assert.strictEqual(result.status, 1, result.output);
    ({ output } = result);
  });

  test.each([
    ["the formatting", "Formatting issues found"],
    ["any", "typescript(no-explicit-any)"],
    ["a focused test", "vitest(no-focused-tests)"],
    ["a skipped test", "vitest(no-disabled-tests)"],
    ["a condition in a test", "vitest(no-conditional-in-test)"],
  ])("%s", (_, diagnostic) => {
    expect(output).toContain(diagnostic);
  });
});

test("Vitest rejects test.only even when run without lint", () => {
  const result = runInWorkspace(["test", "run"], {
    ...covered,
    "tools/sign.test.ts": covered["tools/sign.test.ts"].replace("test(", "test.only("),
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("Unexpected .only modifier");
});

// Fallow counts 50 tokens across the five lines through the last return.
const duplicate = `export function fee(n: number) {
  if (n === 0 || n === 1) return 10;
  if (n === 2 || n === 3) return 15;
  if (n === 4 || n === 5) return 20;
  return -1;
}
`;

function copies(code: string) {
  return { "tools/fee.ts": code, "examples/harbor/fee.ts": code };
}

test("verification rejects duplicates at both minimums", () => {
  const result = verifyWorkspace({ ...covered, ...copies(duplicate) });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("Duplication (1 clone group)");
  expect(result.output).toContain("examples/harbor/fee.ts");
});

const duplication = ["exec", "fallow", "duplication", "--fail-on-findings"];

test.each([
  ["49 tokens", duplicate.replace("-1", "1")],
  ["four lines", duplicate.replace("\n  return", " return")],
])("duplication permits %s", (_, code) => {
  const result = runInWorkspace(duplication, copies(code));
  assert.strictEqual(result.status, 0, result.output);
});

test("duplication rejects the same block in test helpers", () => {
  const result = runInWorkspace(duplication, {
    "app/testing/fee.ts": duplicate,
    "app/tests/fee.ts": duplicate,
  });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("app/tests/fee.ts");
});

test("duplication permits the same block in test files", () => {
  const result = runInWorkspace(duplication, {
    "tools/fee.test.ts": duplicate,
    "examples/harbor/fee.test.ts": duplicate,
  });
  assert.strictEqual(result.status, 0, result.output);
});
