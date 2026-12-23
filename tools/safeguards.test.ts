import { assert, expect, test, vi } from "vite-plus/test";
import { runInWorkspace, verifyWorkspace } from "./testing.ts";

// Let each subprocess report its own 15-second timeout first on cold CI workers. Tests run up to three.
vi.setConfig({ testTimeout: 50_000 });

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

// Nine decisions stay within the complexity limit and leave one branch in 18 for a missed case.
function decisions(cases: number[]) {
  return {
    "rule.ts": `export function label(n: number) {
${Array.from({ length: 9 }, (_, i) => `  if (n === ${i}) return "match";`).join("\n")}
  return "unknown";
}
`,
    "rule.test.ts": `import { expect, test } from "vite-plus/test";
import { label } from "./rule.ts";

test.each(${JSON.stringify(cases).replaceAll(",", ", ")})("label %i", (n) => {
  expect(label(n)).toBeTypeOf("string");
});
`,
  };
}

function inFolder(folder: string, files: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(files).map(([file, contents]) => [`${folder}/${file}`, contents]),
  );
}

const everyCase = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const missedCase = everyCase.slice(1);

test("domain rules need complete branch coverage while other code can miss a branch", () => {
  const elsewhere = verifyWorkspace(inFolder("tools", decisions(missedCase)));
  assert.strictEqual(elsewhere.status, 0, elsewhere.output);

  const core = "capabilities/analysis/core";
  const complete = verifyWorkspace(inFolder(core, decisions(everyCase)));
  assert.strictEqual(complete.status, 0, complete.output);

  const incomplete = verifyWorkspace(inFolder(core, decisions(missedCase)));
  assert.strictEqual(incomplete.status, 1, incomplete.output);
  expect(incomplete.output).toMatch(
    /Coverage for branches \(94\.\d+%\) does not meet .*core.*100%/,
  );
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

function untested(decisionCount: number) {
  return `export function fee(weight: number) {
  let total = 0;
${Array.from({ length: decisionCount }, (_, i) => `  if (weight > ${i}) total += ${i + 2};`).join("\n")}
  return total;
}
`;
}

test("average coverage cannot hide a complex function without tests", () => {
  const simple = verifyWorkspace({ ...wellTested, "tools/fee.ts": untested(3) });
  assert.strictEqual(simple.status, 0, simple.output);

  // An untested function scores complexity² + complexity, so complexity 5 reaches the limit of 30.
  const complex = verifyWorkspace({ ...wellTested, "tools/fee.ts": untested(4) });
  assert.strictEqual(complex.status, 1, complex.output);
  expect(complex.output).not.toContain("does not meet");
  expect(complex.output).toMatch(/30\.0 ! CRAP/);
  expect(complex.output).toContain("tools/fee.ts");
});

test("verification rejects another complex function missing from the coverage report", () => {
  // Like the lint plugin, root configuration runs outside the test suite.
  const result = verifyWorkspace({ ...covered, "fee.config.ts": untested(4) });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("fee.config.ts");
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
  const atLimit = verifyWorkspace(nestedLoops());
  assert.strictEqual(atLimit.status, 0, atLimit.output);

  const overLimit = verifyWorkspace(nestedLoops("  if (limit < 0) total += 1;\n"));
  assert.strictEqual(overLimit.status, 1, overLimit.output);
  expect(overLimit.output).toMatch(/16 ! cognitive/);
});

test("verification rejects copied code but lets tests repeat themselves", () => {
  const { "rule.ts": rule, "rule.test.ts": ruleTest } = decisions(everyCase);
  const original = { "tools/rule.ts": rule, "tools/rule.test.ts": ruleTest };

  const repeatedTest = verifyWorkspace({ ...original, "tools/again.test.ts": ruleTest });
  assert.strictEqual(repeatedTest.status, 0, repeatedTest.output);

  const copied = verifyWorkspace({
    ...original,
    "examples/harbor/rule.ts": rule,
    "examples/harbor/rule.test.ts": ruleTest,
  });
  assert.strictEqual(copied.status, 1, copied.output);
  expect(copied.output).toContain("Duplicates (1 clone group)");
  expect(copied.output).toContain("examples/harbor/rule.ts");
});
