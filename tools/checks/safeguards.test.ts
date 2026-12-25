import { readFileSync } from "node:fs";
import { assert, beforeAll, describe, expect, test, vi } from "vite-plus/test";
import { z } from "zod";
import { runInWorkspace, verifyWorkspace } from "./testing.ts";

// Let each subprocess report its own 15-second timeout first on cold CI workers. Tests run up to two.
vi.setConfig({ testTimeout: 35_000, hookTimeout: 35_000 });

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

test("CI runs every step of verification", () => {
  const { scripts } = z
    .object({ scripts: z.object({ verify: z.string() }) })
    .parse(JSON.parse(readFileSync("package.json", "utf8")));
  const workflow = readFileSync(".github/workflows/verify.yml", "utf8");

  // CI runs the tests in shards, then checks their merged coverage.
  const steps = scripts.verify
    .replace(
      "vp test run --coverage",
      "vp test run --shard= && vp test run --merge-reports --coverage",
    )
    .split(" && ");
  expect(steps.filter((step) => !workflow.includes(step))).toEqual([]);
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

const packageWithTests = {
  ...covered,
  "foundations/sign/sign.ts": sign,
  "foundations/sign/sign.test.ts": covered["tools/sign.test.ts"],
  "foundations/sign/vite.config.ts": `import { defineConfig } from "vite-plus";

export default defineConfig({ test: { name: "sign" } });
`,
};

test("coverage of a package's project alone fails rather than measuring nothing", () => {
  const args = ["test", "run", "--project", "sign", "--coverage"];
  const result = runInWorkspace(args, packageWithTests);
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("--project sign would leave files out of the coverage report");
});

test("the unit project can be measured alone", () => {
  const args = ["test", "run", "--project", "unit", "--coverage"];
  const result = runInWorkspace(args, covered);
  assert.strictEqual(result.status, 0, result.output);
  expect(result.output).toMatch(/sign\.ts +\| +100/u);
});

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

// Enough tested branches to keep average coverage above 90% when one function goes untested.
const wellTested = {
  "tools/signs.ts": `export const signs = [
${Array.from({ length: 150 }, (_, i) => `  (n: number) => (n < ${i} ? -1 : 1),`).join("\n")}
];
`,
  "tools/signs.test.ts": `import { expect, test } from "vite-plus/test";
import { signs } from "./signs.ts";

test("signs", () => {
  for (const sign of signs) {
    expect(sign(-1)).toBe(-1);
    expect(sign(150)).toBe(1);
  }
});
`,
};

const coverage = ["test", "run", "--coverage"];
const core = "capabilities/analysis/core";
const coveredCore = {
  [`${core}/sign.ts`]: sign,
  [`${core}/sign.test.ts`]: covered["tools/sign.test.ts"],
};
const partial = covered["tools/sign.test.ts"].replace("  expect(sign(-1)).toBe(-1);\n", "");

test("a missed branch outside core is allowed above the global minimum", () => {
  const result = runInWorkspace(coverage, {
    ...wellTested,
    ...coveredCore,
    ...covered,
    "tools/sign.test.ts": partial,
  });
  assert.strictEqual(result.status, 0, result.output);
});

test.each([
  ["lines", { [`${core}/missed.ts`]: "export function missed() {\n  return 1;\n}\n" }],
  ["branches", { [`${core}/sign.test.ts`]: partial }],
] as const)("domain rules require complete coverage of %s", (metric, files) => {
  const result = runInWorkspace(coverage, { ...wellTested, ...coveredCore, ...files });
  assert.strictEqual(result.status, 1, result.output);
  const failures = result.output.split("\n").filter((line) => line.includes("does not meet"));
  expect(failures).toEqual([
    expect.stringContaining(
      `Coverage for ${metric} (50%) does not meet "capabilities/*/core/**/*.ts" threshold (100%)`,
    ),
  ]);
});

function untested(decisionCount: number) {
  return `export function fee(weight: number) {
  let total = 0;
${Array.from({ length: decisionCount }, (_, i) => `  if (weight > ${i}) total += ${i + 2};`).join("\n")}
  return total;
}
`;
}

test("verification accepts cognitive complexity 15 and an untested function below the CRAP limit", () => {
  const result = verifyWorkspace({ ...wellTested, ...nestedLoops(), "tools/fee.ts": untested(3) });
  assert.strictEqual(result.status, 0, result.output);
});

test("average coverage cannot hide a complex function without tests", () => {
  // An untested function scores complexity² + complexity, so complexity 5 reaches the limit of 30.
  const complex = verifyWorkspace({ ...wellTested, "tools/fee.ts": untested(4) });
  assert.strictEqual(complex.status, 1, complex.output);
  expect(complex.output).not.toContain("does not meet");
  expect(complex.output).toMatch(/30\.0 ! CRAP/);
  expect(complex.output).toContain("tools/fee.ts");
});

test("the lint plugin exception does not cover new unmeasured functions", () => {
  const plugin = readFileSync("boundaries.plugin.ts", "utf8");
  const result = verifyWorkspace({
    ...covered,
    "boundaries.plugin.ts": `${plugin}\n${untested(4)}`,
  });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toMatch(/boundaries\.plugin\.ts:\d+ fee\s+30\.0 estimated CRAP/);
  expect(result.output).toContain("Unmatched-coverage gate failed");
});

function nestedLoops(extra = "") {
  // Nested decisions cost more: 1 + 2 for the loops and 3 for each condition inside them.
  return {
    "tools/tally.ts": `export function tally(groups: number[][], limit: number) {
  let total = 0;
  for (const group of groups) {
    for (const value of group) {
      if (value > limit) total += 1;
      if (value === 7) total += 2;
      if (value === 8) total += 3;
      if (value === 9) total += 4;
    }
  }
${extra}  return total;
}
`,
    "tools/tally.test.ts": `import { expect, test } from "vite-plus/test";
import { tally } from "./tally.ts";

test("tally", () => {
  expect(tally([[1, 7, 8, 9]], 1)).toBe(12);
  expect(tally([], -1)).toBeTypeOf("number");
});
`,
  };
}

test("verification rejects tested code that is too nested to follow", () => {
  const overLimit = verifyWorkspace(nestedLoops("  if (limit < 0) total += 1;\n"));
  assert.strictEqual(overLimit.status, 1, overLimit.output);
  expect(overLimit.output).toMatch(/16 ! cognitive/);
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
  expect(result.output).toContain("Duplicates (1 clone group)");
  expect(result.output).toContain("examples/harbor/fee.ts");
});

const dupes = ["exec", "fallow", "dupes", "--fail-on-issues"];

test.each([
  ["49 tokens", duplicate.replace("-1", "1")],
  ["four lines", duplicate.replace("\n  return", " return")],
])("duplication permits %s", (_, code) => {
  const result = runInWorkspace(dupes, copies(code));
  assert.strictEqual(result.status, 0, result.output);
});

test("duplication permits the same block in test files", () => {
  const result = runInWorkspace(dupes, {
    "tools/fee.test.ts": duplicate,
    "examples/harbor/fee.test.ts": duplicate,
  });
  assert.strictEqual(result.status, 0, result.output);
});
