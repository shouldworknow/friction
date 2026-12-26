import { assert, expect, test, vi } from "vite-plus/test";
import { covered, runInWorkspace, sign, verifyWorkspace, wellTested } from "./testing.ts";

// Let each subprocess report its own 15-second timeout first on cold CI workers. Tests run up to two.
vi.setConfig({ testTimeout: 35_000, hookTimeout: 35_000 });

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
