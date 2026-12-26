import { assert, expect, test, vi } from "vite-plus/test";
import {
  capability,
  expectBoundaryErrors,
  fixtureManifest,
  runInWorkspace,
  sign,
} from "./testing.ts";

// Let the subprocess report its own timeout first on cold CI workers.
vi.setConfig({ testTimeout: 20_000 });

test("fixtures resolve workspace packages only for consumers that declare them", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...capability("one"),
    ...capability("two"),
    "capabilities/two/index.ts": 'export { run } from "@friction/one";',
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toMatch(/two\/index\.ts:.*typescript\(TS2307\)/);
});

test("the app, capabilities, examples and evaluations can use public package exports", () => {
  const result = runInWorkspace(["check"], {
    ...capability("one"),
    ...capability("two", ["one"]),
    "capabilities/two/core/id.ts": 'export { empty, type Id } from "@friction/one/core";\n',
    "capabilities/two/core/value.ts": 'export { empty } from "./model.ts";\n',
    "capabilities/two/execute.ts": 'export { run } from "@friction/one";\n',
    "app/package.json": fixtureManifest("app", {}, ["two"]),
    "app/entrypoints/main.ts": 'export { run } from "@friction/two";\n',
    "examples/demo/package.json": fixtureManifest("demo", "./demo.ts", ["two"]),
    "evals/package.json": fixtureManifest("evals", "./demo.ts", ["demo"]),
    "examples/demo/demo.ts": 'export { run } from "@friction/two";\n',
    "evals/demo.ts": 'export { run } from "@friction/demo";\n',
  });

  assert.strictEqual(result.status, 0, result.output);
});

test("the app assembles interfaces and capabilities over shared foundations", () => {
  const result = runInWorkspace(["check"], {
    "foundations/database/package.json": fixtureManifest("database", "./index.ts"),
    "foundations/database/index.ts": sign,
    ...capability("sources", ["database"]),
    "capabilities/sources/persistence/query.ts": 'export { sign } from "@friction/database";\n',
    "interfaces/cli/package.json": fixtureManifest("cli", "./index.ts", ["sources"]),
    "interfaces/cli/index.ts": 'export { run } from "@friction/sources";\n',
    "app/package.json": fixtureManifest("app", {}, ["cli", "database", "sources"]),
    "app/entrypoints/cli.ts": 'export { run } from "@friction/cli";\n',
    "app/assembly/server.ts": 'export { run } from "@friction/sources";\n',
    "app/database/migrate.ts": 'export { sign } from "@friction/database";\n',
  });

  assert.strictEqual(result.status, 0, result.output);
});

test("lower layers cannot depend on consumers, even through public exports", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    "app/package.json": fixtureManifest("app", "./index.ts"),
    "app/index.ts": sign,
    "interfaces/cli/package.json": fixtureManifest("cli", "./index.ts", ["app"]),
    "interfaces/cli/index.ts": sign,
    "interfaces/cli/start.ts": 'export { sign } from "@friction/app";',
    ...capability("workspaces"),
    ...capability("access", ["workspaces", "cli"]),
    "capabilities/access/grant.ts": `export type { Id } from "@friction/workspaces/core";
export { sign } from "@friction/cli";`,
    "foundations/db/package.json": fixtureManifest("db", {}, ["workspaces", "cli"]),
    "foundations/db/query.ts": `export { run } from "@friction/workspaces";
export const load = () => import("@friction/cli");`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "start.ts", [1]);
  expectBoundaryErrors(result.output, "grant.ts", [1, 2]);
  expectBoundaryErrors(result.output, "query.ts", [1, 2]);
});

test("the CLI client shares contracts without importing its private server", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    "interfaces/cli/import/contract.ts": "export type Command = string;",
    "interfaces/cli/import/server.ts": 'export type { Command } from "./contract.ts";',
    "interfaces/cli/import/client.ts": `export type { Command } from "./contract.ts";
export type { Command as Internal } from "./server.ts";`,
    "interfaces/cli/import/client/start.ts": 'export const start = () => import("../server.ts");',
  });
  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "client.ts", [2]);
  expectBoundaryErrors(result.output, "start.ts", [1]);
  expect(result.output).not.toContain("client.ts:1:");
});

test("another package's files are reached only through its exports, even by tests and types", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...capability("one"),
    ...capability("two", ["one"]),
    "app/entrypoints/main.ts": 'export { run } from "../../capabilities/one/index.ts";',
    "capabilities/two/execute.test.ts": 'export { sample } from "../one/testing.ts";',
    "capabilities/two/execute.ts": `export type { Id } from "../one/core/model.ts";
export const load = () => import("../one/index.ts");
export type { Id as Private } from "@friction/one/core/model.ts";
`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "main.ts", [1]);
  expectBoundaryErrors(result.output, "execute.test.ts", [1]);
  expectBoundaryErrors(result.output, "execute.ts", [1, 2]);
  expect(result.output).toMatch(/execute\.ts:3:.*boundaries\(no-unknown-dependencies\)/);
});

test("capabilities and examples cannot depend on the code that uses them", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...capability("two", ["demo"]),
    "examples/demo/package.json": fixtureManifest("demo", "./demo.ts"),
    "examples/demo/demo.ts": sign,
    "app/entrypoints/main.ts": sign,
    "evals/demo.ts": sign,
    "tools/demo.ts": sign,
    "examples/demo/runner.ts": 'export { sign } from "../../evals/demo.ts";',
    "capabilities/two/execute.ts": `export { sign } from "@friction/demo";
export { sign as evaluate } from "../../evals/demo.ts";
export { sign as tool } from "../../tools/demo.ts";
export { sign as start } from "../../app/entrypoints/main.ts";
`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "runner.ts", [1]);
  expectBoundaryErrors(result.output, "execute.ts", [1, 2, 3, 4]);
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
    "capabilities/two/testing/nested.ts": sign,
    "capabilities/two/model.test.ts": sign,
    "examples/demo/package.json": fixtureManifest("demo", { "./testing": "./helpers.ts" }),
    "examples/demo/helpers.ts": sign,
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
