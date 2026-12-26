import { readFileSync } from "node:fs";
import { assert, expect, test, vi } from "vite-plus/test";
import { covered, runInWorkspace, verifyWorkspace, wellTested } from "./testing.ts";

// Let each subprocess report its own 15-second timeout first on cold CI workers. Tests run up to two.
vi.setConfig({ testTimeout: 35_000, hookTimeout: 35_000 });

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

function untested(decisionCount: number) {
  return `export function fee(weight: number) {
  let total = 0;
${Array.from({ length: decisionCount }, (_, i) => `  if (weight > ${i}) total += ${i + 2};`).join("\n")}
  return total;
}
`;
}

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

test("verification rejects tested code that is too nested to follow", () => {
  const overLimit = verifyWorkspace(nestedLoops("  if (limit < 0) total += 1;\n"));
  assert.strictEqual(overLimit.status, 1, overLimit.output);
  expect(overLimit.output).toMatch(/16 ! cognitive/);
});
