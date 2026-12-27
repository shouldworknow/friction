import { spawnSync } from "node:child_process";
import { assert, expect, test } from "vite-plus/test";
import { runInWorkspace } from "./testing.ts";

const check = [
  "exec",
  "fallow",
  "dead-code",
  "--include-entry-exports",
  "--only-rules",
  "unused-file,unused-export,unused-type,unused-dependency,stale-suppression",
  "--fail-on-findings",
];

// Run against the whole checkout. The other safeguard tests deliberately
// omit consumers and create unreachable files to exercise coverage limits.
test("workspace files, exports and runtime dependencies have consumers", () => {
  const result = spawnSync("vp", check, { encoding: "utf8" });
  assert.ifError(result.error);
  assert.strictEqual(result.status, 0, result.stdout + result.stderr);
});

const used = {
  "tools/consumer.test.ts": `import { testHelperPatterns, restrictedExports } from "../boundaries.config.ts";
import type { Current } from "./contract.ts";
const current: Current = { testHelperPatterns, restrictedExports };`,
  "tools/contract.ts": "export type Current = object;",
  "examples/harbor/server/src/stdio.ts": "console.log('started by path');",
};

test("the check accepts consumed types and the Harbor stdio executable", () => {
  const result = runInWorkspace(check, used);
  assert.strictEqual(result.status, 0, result.output);
});

test("the check rejects orphan files, unused exports and unused runtime dependencies", () => {
  const result = runInWorkspace(check, {
    ...used,
    "tools/orphan.ts": "export const orphan = 1;",
    "tools/contract.ts": "export type Current = object; export const unusedLabel = 1;",
    "capabilities/demo/package.json": JSON.stringify({
      name: "@friction/demo",
      private: true,
      exports: "./index.ts",
      dependencies: { "retired-library": "1.0.0" },
    }),
    "capabilities/demo/index.ts": 'export type Former = "old";',
  });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("tools/orphan.ts");
  expect(result.output).toContain("unusedLabel");
  expect(result.output).toContain("Former");
  expect(result.output).toContain("retired-library");
});
