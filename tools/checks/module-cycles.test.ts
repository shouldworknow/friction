import { readFileSync } from "node:fs";
import { assert, expect, test, vi } from "vite-plus/test";
import project from "../../package.json" with { type: "json" };
import { capability, fixtureManifest, runInWorkspace, verifyWorkspace } from "./testing.ts";

// Let the subprocess report its own timeout first on cold CI workers.
vi.setConfig({ testTimeout: 20_000 });

test("lint rejects cycles through types as well as values", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    "capabilities/one/a.ts": 'import type { B } from "./b.ts"; export type A = { b: B };',
    "capabilities/one/b.ts": 'import type { A } from "./a.ts"; export type B = { a: A };',
    "capabilities/one/inline.ts": 'export type Inline = import("./a.ts").A;',
    "capabilities/one/c.ts": 'export { d } from "./d.ts"; export const c = 1;',
    "capabilities/one/d.ts": 'export { c } from "./c.ts"; export const d = 2;',
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toMatch(/inline\.ts:.*typescript\(consistent-type-imports\)/);
  expect(result.output).toMatch(/a\.ts:.*import\(no-cycle\)/);
  expect(result.output).toMatch(/c\.ts:.*import\(no-cycle\)/);
});

test("verification rejects a dynamic import with a type-only path back", () => {
  const result = verifyWorkspace({
    "tools/checks/dynamic-imports.test.ts": readFileSync(
      "tools/checks/dynamic-imports.test.ts",
      "utf8",
    ),
    "capabilities/one/a.ts":
      'export type A = string;\nexport const load = () => import("./b.ts");\n',
    "capabilities/one/b.ts": 'import type { A } from "./a.ts";\nexport const b: A = "";\n',

    "capabilities/one/a.test.ts": `import { expect, test } from "vite-plus/test";
import { load } from "./a.ts";

test("load", async () => expect((await load()).b).toBe(""));
`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("[imports/dynamic-cycle]");
  expect(result.output).toContain(
    "capabilities/one/a.ts → capabilities/one/b.ts → capabilities/one/a.ts",
  );
});

test("installation rejects package cycles through test dependencies", () => {
  const result = runInWorkspace(["install", "--offline", "--ignore-scripts", "--lockfile-only"], {
    "package.json": JSON.stringify({ private: true, packageManager: project.packageManager }),
    ...capability("one", ["two"]),
    "capabilities/two/package.json": JSON.stringify({
      name: "@friction/two",
      devDependencies: { "@friction/one": "workspace:*" },
    }),
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("ERR_PNPM_DISALLOW_WORKSPACE_CYCLES");
});

test("installation discovers cycles through the app, interfaces and foundations", () => {
  const result = runInWorkspace(["install", "--offline", "--ignore-scripts", "--lockfile-only"], {
    "package.json": JSON.stringify({ private: true, packageManager: project.packageManager }),
    "app/package.json": fixtureManifest("app", {}, ["cli"]),
    "interfaces/cli/package.json": fixtureManifest("cli", {}, ["database"]),
    "foundations/database/package.json": fixtureManifest("database", {}, ["app"]),
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("ERR_PNPM_DISALLOW_WORKSPACE_CYCLES");
});

test("verification rejects a package cycle even when individual files are acyclic", () => {
  const result = verifyWorkspace({
    ...capability("one", ["two"]),
    ...capability("two", ["one"]),
    "capabilities/one/index.ts": 'export type { Id } from "@friction/two/core";\n',
    "capabilities/two/index.ts": 'export type { Id } from "@friction/one/core";\n',
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("Package cycles");
  expect(result.output).toContain("@friction/one");
  expect(result.output).toContain("@friction/two");
});
