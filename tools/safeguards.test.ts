import { assert, expect, test, vi } from "vite-plus/test";
import { runInWorkspace, verifyWorkspace } from "./testing.ts";

// Let the subprocess report its own timeout first on cold CI workers.
vi.setConfig({ testTimeout: 20_000 });

const sign = "export const sign = (n: number) => (n < 0 ? -1 : 1);\n";
const covered = {
  "tools/sign.ts": sign,
  "tools/sign.test.ts": `import { expect, test } from "vite-plus/test";
import { sign } from "./sign.ts";

test("sign", () => {
  expect(sign(-1)).toBe(-1);
  expect(sign(1)).toBe(1);
});
`,
};

test("verification accepts fully tested code", () => {
  const result = verifyWorkspace(covered);
  assert.strictEqual(result.status, 0, result.output);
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

test("unimported files in every source area count toward all four coverage thresholds", () => {
  const result = verifyWorkspace({
    ...covered,
    "app/assembly/missed.ts": sign,
    "interfaces/cli/missed.ts": sign,
    "foundations/database/missed.ts": sign,
    "app/entrypoints/missed.ts": sign,
    "app/runtime/local/missed.ts": sign,
    "capabilities/analysis/missed.ts": sign,
    "capabilities/analysis/core/missed.ts": sign,
    "evals/analysis/missed.ts": sign,
    "examples/harbor/analysis/missed.ts": sign,
    "examples/harbor/server/src/missed.ts": sign,
    "tools/missed.ts": sign,
  });

  assert.strictEqual(result.status, 1, result.output);
  // One of twelve identical modules runs. Omitting a source area or depth changes the percentage.
  for (const metric of ["lines", "branches", "functions", "statements"]) {
    expect(result.output).toContain(
      `Coverage for ${metric} (8.33%) does not meet global threshold (90%)`,
    );
  }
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

test("verification rejects unchecked data, incomplete switches, lost promises and browser globals", () => {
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
  expect(result.output).toContain("typescript(TS2322)");
  expect(result.output).toContain("typescript(no-unsafe-assignment)");
  expect(result.output).toContain("typescript(switch-exhaustiveness-check)");
  expect(result.output).toContain("typescript(no-floating-promises)");
  expect(result.output).toContain("typescript(no-misused-promises)");
  for (const name of ["document", "window"]) {
    expect(result.output).toContain(`eslint(no-restricted-globals): Unexpected use of '${name}'`);
  }
  expect(result.output).toContain("typescript(TS2304)");
});

test("verification reports test lint violations even when formatting fails", () => {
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
  expect(result.output).toContain("Formatting issues found");
  expect(result.output).toContain("typescript(no-explicit-any)");
  expect(result.output).toContain("vitest(no-focused-tests)");
  expect(result.output).toContain("vitest(no-disabled-tests)");
  expect(result.output).toContain("vitest(no-conditional-in-test)");
});

test("Vitest rejects test.only even when run without lint", () => {
  const result = runInWorkspace(["test", "run"], {
    ...covered,
    "tools/sign.test.ts": covered["tools/sign.test.ts"].replace("test(", "test.only("),
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("Unexpected .only modifier");
});

function functionsAtLimit(extra: 0 | 1) {
  // Complexity starts at one. Four lines of count() surround the increments.
  return {
    "tools/complexity.ts": `export function label(n: number) {
${Array.from({ length: 9 + extra }, (_, i) => `  if (n === ${i}) return "match";`).join("\n")}
  return "unknown";
}`,
    "tools/depth.ts": `export function nested(n: number) {
  ${"if (n) {".repeat(3 + extra)} return n; ${"}".repeat(3 + extra)}
  return 0;
}`,
    "tools/length.ts": `export function count() {
  let n = 0;
  // Comments and blank lines are free.

${"  n++;\n".repeat(56 + extra)}  return n;
}`,
  };
}

test("lint accepts functions at the complexity, nesting and line limits", () => {
  const result = runInWorkspace(["lint"], functionsAtLimit(0));
  assert.strictEqual(result.status, 0, result.output);
});

test("lint rejects one extra decision, nesting level or line of code", () => {
  const result = runInWorkspace(["lint"], functionsAtLimit(1));
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("eslint(complexity)");
  expect(result.output).toContain("eslint(max-depth)");
  expect(result.output).toContain("eslint(max-lines-per-function)");
});
