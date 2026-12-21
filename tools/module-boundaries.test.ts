import { readFileSync } from "node:fs";
import { assert, expect, test, vi } from "vite-plus/test";
import project from "../package.json" with { type: "json" };
import { runInWorkspace, verifyWorkspace } from "./testing.ts";

// Let the subprocess report its own timeout first on cold CI workers.
vi.setConfig({ testTimeout: 20_000 });

const exportedFunction = "export const sign = (n: number) => (n < 0 ? -1 : 1);\n";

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
    "tools/dynamic-imports.test.ts": readFileSync("tools/dynamic-imports.test.ts", "utf8"),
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

test("verification rejects a package cycle even when individual files are acyclic", () => {
  const result = verifyWorkspace({
    ...capability("one", ["two"]),
    ...capability("two", ["one"]),
    "capabilities/one/index.ts": 'export type { Id } from "@friction/two/model";\n',
    "capabilities/two/index.ts": 'export type { Id } from "@friction/one/model";\n',
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("Package cycles");
  expect(result.output).toContain("@friction/one");
  expect(result.output).toContain("@friction/two");
});

test("fixtures resolve workspace packages only for consumers that declare them", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...capability("one"),
    ...capability("two"),
    "capabilities/two/index.ts": 'export { run } from "@friction/one";',
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toMatch(/two\/index\.ts:.*typescript\(TS2307\)/);
});

test("capabilities, examples and evaluations can use public package exports", () => {
  const result = runInWorkspace(["check"], {
    ...capability("one"),
    ...capability("two", ["one"]),
    "capabilities/two/core/id.ts": 'export { empty, type Id } from "@friction/one/model";\n',
    "capabilities/two/core/value.ts": 'export { empty } from "./model.ts";\n',
    "capabilities/two/execute.ts": 'export { run } from "@friction/one";\n',
    "examples/demo/package.json": fixtureManifest("demo", "./demo.ts", ["two"]),
    "evals/package.json": fixtureManifest("evals", "./demo.ts", ["demo"]),
    "examples/demo/demo.ts": 'export { run } from "@friction/two";\n',
    "evals/demo.ts": 'export { run } from "@friction/demo";\n',
  });

  assert.strictEqual(result.status, 0, result.output);
});

test("package boundaries apply to tests, re-exports, types and dynamic imports", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...capability("one"),
    ...capability("two", ["one", "demo"]),
    "examples/demo/package.json": fixtureManifest("demo", "./demo.ts"),
    "examples/demo/demo.ts": exportedFunction,
    "evals/demo.ts": exportedFunction,
    "tools/demo.ts": exportedFunction,
    "examples/demo/runner.ts": 'export { sign } from "../../evals/demo.ts";',
    "capabilities/two/execute.test.ts": 'export { sample } from "../one/testing.ts";',
    "capabilities/two/execute.ts": `export { sign } from "@friction/demo";
export { sign as evaluate } from "../../evals/demo.ts";
export { sign as tool } from "../../tools/demo.ts";
export type { Id } from "../one/core/model.ts";
export const load = () => import("../one/index.ts");
export type { Id as Private } from "@friction/one/core/model.ts";
`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "runner.ts", [1]);
  expectBoundaryErrors(result.output, "execute.test.ts", [1]);
  expectBoundaryErrors(result.output, "execute.ts", [1, 2, 3, 4, 5]);
  expect(result.output).toMatch(/execute\.ts:6:.*boundaries\(no-unknown-dependencies\)/);
});

test("domain models cannot reach orchestration or I/O even through a public export", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...capability("one"),
    ...capability("two", ["one"]),
    "capabilities/testing/core/production.ts": 'export { readFile } from "node:fs";',
    "capabilities/two/core/rule.ts": `export { run } from "../index.ts";
export { run as other } from "@friction/one";
export type { Stats } from "node:fs";
export const load = () => import("node:http");
export { z } from "zod";
export type { Id } from "../../one/core/model.ts";
`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "production.ts", [1]);
  expectBoundaryErrors(result.output, "rule.ts", [1, 2, 3, 4, 5, 6]);
});

test("tests can use local helpers and another capability's testing export", () => {
  const result = runInWorkspace(["check"], {
    ...capability("one"),
    ...capability("two", ["one"]),
    "capabilities/two/core/model.test.ts": `import { expect, test } from "vite-plus/test";
import { sample } from "@friction/one/testing";
import { sample as local } from "../testing.ts";

test("samples", () => expect(sample).toBe(local));
`,
  });

  assert.strictEqual(result.status, 0, result.output);
});

test("production code cannot import test code or expose it through a public entry", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...capability("one"),
    ...capability("two", ["one"]),
    "capabilities/two/testing/nested.ts": exportedFunction,
    "capabilities/two/model.test.ts": exportedFunction,
    "examples/demo/package.json": fixtureManifest("demo", { "./testing": "./helpers.ts" }),
    "examples/demo/helpers.ts": exportedFunction,
    "evals/package.json": fixtureManifest("evals", "./runner.ts", ["demo"]),
    "evals/runner.ts": 'export { sign } from "@friction/demo/testing";',
    "capabilities/two/index.ts": `export { sample } from "./testing.ts";
export { sample as other } from "@friction/one/testing";
export { sign } from "./model.test.ts";
export { sign as nested } from "./testing/nested.ts";
`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "index.ts", [1, 2, 3, 4]);
  expectBoundaryErrors(result.output, "runner.ts", [1]);
});

function fixtureManifest(
  name: string,
  exports: string | Record<string, string>,
  dependencies: string[] = [],
) {
  const pkg = {
    name: `@friction/${name}`,
    type: "module",
    exports,
    dependencies: Object.fromEntries(
      dependencies.map((dep) => [`@friction/${dep}`, "workspace:*"]),
    ),
  };
  return JSON.stringify(pkg, null, 2) + "\n";
}

function capability(name: string, dependencies: string[] = []) {
  const root = `capabilities/${name}`;
  const exports = {
    ".": "./index.ts",
    "./model": "./core/model.ts",
    "./testing": "./testing.ts",
  };

  return {
    [`${root}/package.json`]: fixtureManifest(name, exports, dependencies),
    [`${root}/index.ts`]: "export const run = () => 1;\n",
    [`${root}/core/model.ts`]: 'export type Id = string;\nexport const empty = "";\n',
    [`${root}/testing.ts`]: "export const sample = 1;\n",
  };
}

function expectBoundaryErrors(output: string, file: string, lines: number[]) {
  const diagnostics = output
    .split("\n")
    .filter((line) => line.includes("boundaries(dependencies)"));

  for (const line of lines) {
    expect(diagnostics).toContainEqual(expect.stringContaining(`${file}:${line}:`));
  }
}
