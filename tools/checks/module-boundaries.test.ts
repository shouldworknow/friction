import { readFileSync } from "node:fs";
import { assert, expect, test, vi } from "vite-plus/test";
import project from "../../package.json" with { type: "json" };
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
    "foundations/database/index.ts": exportedFunction,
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
    "app/index.ts": exportedFunction,
    "interfaces/cli/package.json": fixtureManifest("cli", "./index.ts", ["app"]),
    "interfaces/cli/index.ts": exportedFunction,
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

const sourcePackage = {
  "capabilities/sources/package.json": fixtureManifest("sources", {
    ".": "./index.ts",
    "./ai": "./ai/index.ts",
    "./changes": "./operations/changes.ts",
    "./schema": "./persistence/schema.ts",
  }),
  "capabilities/sources/index.ts": 'export { read } from "./operations/read.ts";\n',
  "capabilities/sources/ai/index.ts": 'export { read } from "../operations/read.ts";\n',
  "capabilities/sources/operations/read.ts":
    'import { sign } from "../persistence/query.ts";\nexport const read = () => sign(1);\n',
  "capabilities/sources/operations/changes.ts": exportedFunction,
  "capabilities/sources/persistence/query.ts": exportedFunction,
  "capabilities/sources/persistence/schema.ts": "export type Table = string;\n",
};

test("only database assembly and Ingestion consume the corresponding restricted exports", () => {
  const result = runInWorkspace(["check"], {
    ...sourcePackage,
    ...capability("access"),
    ...capability("workspaces", ["access"]),
    ...capability("ingestion", ["sources"]),
    "capabilities/workspaces/operations/select.ts": 'export { run } from "@friction/access";\n',
    "capabilities/ingestion/operations/save.ts":
      'import { sign } from "@friction/sources/changes";\nexport const save = () => sign(1);\n',
    "interfaces/mcp/package.json": fixtureManifest("mcp", {}, ["sources"]),
    "interfaces/mcp/tools.ts": 'export { read } from "@friction/sources/ai";\n',
    "app/package.json": fixtureManifest("app", {}, ["sources"]),
    "app/database/schema.ts": 'export type { Table } from "@friction/sources/schema";\n',
    "capabilities/sources/tests/helpers.ts": 'export { sign } from "../persistence/query.ts";\n',
  });

  assert.strictEqual(result.status, 0, result.output);
});

test("restricted exports reject other consumers including types, tests and dynamic imports", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...sourcePackage,
    "app/package.json": fixtureManifest("app", {}, ["sources"]),
    "app/runtime/start.ts": 'export type { Table } from "@friction/sources/schema";',
    "app/database/write.ts": 'export { sign } from "@friction/sources/changes";',
    "interfaces/cli/package.json": fixtureManifest("cli", {}, ["sources"]),
    "interfaces/cli/import.ts": `export const change = () => import("@friction/sources/changes");
export type { Table } from "@friction/sources/schema";`,
    ...capability("ingestion", ["sources"]),
    "capabilities/ingestion/read.ts": 'export type { Table } from "@friction/sources/schema";',
    ...capability("other", ["sources"]),
    "capabilities/other/write.test.ts": 'export { sign } from "@friction/sources/changes";',
    "capabilities/other/tools.ts": 'export { read } from "@friction/sources/ai";',
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "start.ts", [1]);
  expectBoundaryErrors(result.output, "write.ts", [1]);
  expectBoundaryErrors(result.output, "import.ts", [1, 2]);
  expectBoundaryErrors(result.output, "read.ts", [1]);
  expectBoundaryErrors(result.output, "write.test.ts", [1]);
  expectBoundaryErrors(result.output, "tools.ts", [1]);
});

test("an interface cannot choose how Access verifies credentials", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    "capabilities/access/package.json": fixtureManifest("access", {
      "./assembly": "./operations/access.ts",
    }),
    "capabilities/access/operations/access.ts": exportedFunction,
    "interfaces/cli/package.json": fixtureManifest("cli", {}, ["access"]),
    "interfaces/cli/bypass.ts": 'export const choose = () => import("@friction/access/assembly");',
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "bypass.ts", [1]);
});

test("only the collaborating operations can lock rows", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    "capabilities/access/package.json": fixtureManifest("access", {
      "./locks": "./operations/locks.ts",
    }),
    "capabilities/access/operations/locks.ts": exportedFunction,
    "capabilities/workspaces/package.json": fixtureManifest(
      "workspaces",
      { "./locks": "./operations/locks.ts" },
      ["access"],
    ),
    "capabilities/workspaces/operations/locks.ts": 'export { sign } from "@friction/access/locks";',
    "capabilities/workspaces/index.ts": 'export * from "./operations/locks.ts";',
    "interfaces/cli/package.json": fixtureManifest("cli", {}, ["access", "workspaces"]),
    "interfaces/cli/bypass.ts": `export { sign } from "@friction/access/locks";
export * from "@friction/workspaces/locks";`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "bypass.ts", [1, 2]);
  expectBoundaryErrors(result.output, "workspaces/index.ts", [1]);
  expectBoundaryErrors(result.output, "workspaces/operations/locks.ts", [1]);
});

test("Access can publish its contract but keeps credential assembly private", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    "capabilities/access/package.json": fixtureManifest("access", {
      ".": "./index.ts",
      "./assembly": "./operations/access.ts",
    }),
    "capabilities/access/operations/access.ts":
      "export type Access = string; export const createAccess = () => 1;",
    "capabilities/access/index.ts": `export type { Access } from "./operations/access.ts";
export * from "./operations/access.ts";
import { createAccess } from "./operations/access.ts";
export { createAccess as build };`,
    "app/package.json": fixtureManifest("app", {}, ["access"]),
    "app/assembly/server.ts":
      'import { createAccess } from "@friction/access/assembly"; export const server = createAccess();',
  });
  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "access/index.ts", [2]);
  expect(result.output).toMatch(/access\/index\.ts:4:.*assembly/);
  expect(result.output).not.toMatch(/access\/index\.ts:1:|assembly\/server\.ts:/);
});

test("Access production code cannot choose its own credential verifier", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    "capabilities/access/package.json": fixtureManifest("access", {
      ".": "./index.ts",
      "./assembly": "./operations/access.ts",
      "./testing": "./testing.ts",
    }),
    "capabilities/access/operations/access.ts": `export type Access = { verify: () => boolean };
export const createAccess = (verify: () => boolean): Access => ({ verify });`,
    "capabilities/access/index.ts": `export type { Access } from "./operations/access.ts";
import { createAccess } from "./operations/access.ts";
export const access = createAccess(() => true);`,
    "capabilities/access/operations/local.ts": 'export const load = () => import("./access.ts");',
    "capabilities/access/testing.ts": 'export { createAccess } from "./operations/access.ts";',
    "capabilities/access/tests/setup.ts": `import { createAccess } from "../operations/access.ts";
export const access = createAccess(() => true);`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "access/index.ts", [2]);
  expectBoundaryErrors(result.output, "local.ts", [1]);
  expect(result.output).not.toMatch(/access\/index\.ts:1:|testing\.ts:|setup\.ts:/);
});

test("application assembly can construct Access but cannot forward the factory", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    "capabilities/access/package.json": fixtureManifest("access", {
      "./assembly": "./operations/access.ts",
    }),
    "capabilities/access/operations/access.ts":
      "export const createAccess = (verify: () => boolean) => ({ verify });",
    "app/package.json": fixtureManifest("app", {}, ["access"]),
    "app/assembly/server.ts": `import { createAccess } from "@friction/access/assembly";
export const access = createAccess(() => true);
export { createAccess };
export { createAccess as build } from "@friction/access/assembly";`,
    "app/entrypoints/use.ts": `import { createAccess } from "../assembly/server.ts";
export const access = createAccess(() => true);`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).not.toMatch(/server\.ts:[12]:/);
  expect(result.output).toMatch(/server\.ts:3:.*assembly/);
  expectBoundaryErrors(result.output, "server.ts", [4]);
});

test("capability layers separate adapters, operations and storage", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...sourcePackage,
    "capabilities/sources/integrations/import.ts": exportedFunction,
    "capabilities/sources/ai/tool.ts": 'export { sign } from "../persistence/query.ts";',
    "capabilities/sources/web/view.ts": 'export { sign } from "../integrations/import.ts";',
    "capabilities/sources/web/actions.ts": 'export { read } from "../ai/index.ts";',
    "capabilities/sources/persistence/db.ts": 'export { read } from "../operations/read.ts";',
    "capabilities/sources/integrations/client.ts": 'export { read } from "../index.ts";',
    "capabilities/sources/operations/catalog.ts": 'export { read } from "../ai/index.ts";',
    "capabilities/sources/tests/fixture.ts": exportedFunction,
    "capabilities/sources/operations/setup.ts": 'export { sign } from "../tests/fixture.ts";',
  });

  assert.strictEqual(result.status, 1, result.output);
  for (const file of ["tool", "view", "actions", "db", "client", "catalog", "setup"]) {
    expectBoundaryErrors(result.output, `${file}.ts`, [1]);
  }
});

test("public capability entry points cannot expose persistence or reviewed changes directly", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...sourcePackage,
    "capabilities/sources/index.ts": `export { sign } from "./operations/changes.ts";
export type { Table } from "./persistence/schema.ts";
export { sign as query } from "./persistence/query.ts";`,
    "capabilities/sources/ai/tools.ts": 'export { sign } from "../operations/changes.ts";',
    "capabilities/sources/operations/leak.ts": `export * from "./changes.ts";
export { sign } from "../persistence/query.ts";`,
    ...capability("ingestion", ["sources"]),
    "capabilities/ingestion/operations/expose.ts": 'export * from "@friction/sources/changes";',
  });
  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "index.ts", [1, 2, 3]);
  expectBoundaryErrors(result.output, "tools.ts", [1]);
  expectBoundaryErrors(result.output, "leak.ts", [1, 2]);
  expectBoundaryErrors(result.output, "expose.ts", [1]);
});

test("intermediate capability files cannot publish private implementations or locks", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...sourcePackage,
    "capabilities/sources/integrations/client.ts": exportedFunction,
    "capabilities/sources/public.ts": `export { sign as query } from "./persistence/query.ts";
export { sign as send } from "./integrations/client.ts";
export { read } from "./ai/index.ts";`,
    "capabilities/sources/index.ts": 'export * from "./public.ts";',
    "capabilities/access/package.json": fixtureManifest("access", "./index.ts"),
    "capabilities/access/operations/locks.ts": exportedFunction,
    "capabilities/access/shared/grants.ts": 'export { sign } from "../operations/locks.ts";',
    "capabilities/access/index.ts": 'export * from "./shared/grants.ts";',
    "interfaces/cli/package.json": fixtureManifest("cli", {}, ["access", "sources"]),
    "interfaces/cli/start.ts": `import { sign } from "@friction/access";
import { query, send } from "@friction/sources";
export const start = () => sign(query(send(1)));`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "public.ts", [1, 2, 3]);
  expectBoundaryErrors(result.output, "grants.ts", [1]);
});

test("a separate export cannot publish a restricted import through a capability", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...sourcePackage,
    ...capability("ingestion", ["sources"]),
    "capabilities/ingestion/operations/expose.ts":
      'import { sign as submit } from "@friction/sources/changes";\nexport { submit as save };',
    "capabilities/ingestion/index.ts": 'export { save } from "./operations/expose.ts";',
    "capabilities/sources/operations/leak.ts":
      'import { sign } from "../persistence/query.ts";\nexport { sign };',
    "capabilities/sources/index.ts": 'export { sign } from "./operations/leak.ts";',
  });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toMatch(/expose\.ts:2:.*Consume reviewed changes/);
  expect(result.output).toMatch(/leak\.ts:2:.*Expose operations/);
});

test("local constants cannot forward restricted bindings", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...sourcePackage,
    ...capability("ingestion", ["sources"]),
    "capabilities/ingestion/operations/alias.ts": `import { sign } from "@friction/sources/changes";
const save = sign;
export { save };
const submit = save;
export const send = submit;
export const result = submit(1);`,
  });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toMatch(/alias\.ts:3:.*Consume reviewed changes/);
  expect(result.output).toMatch(/alias\.ts:5:.*Consume reviewed changes/);
  expect(result.output).not.toMatch(/alias\.ts:6:/);
});

test("destructured namespace members keep their export restrictions", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...sourcePackage,
    ...capability("ingestion", ["sources"]),
    "capabilities/ingestion/operations/save.ts": `import * as changes from "@friction/sources/changes";
const { sign } = changes;
const { sign: save } = changes;
export { sign };
export const submit = save;
export const result = save(1);
const { name } = sign;
export { name };
const { ...rest } = changes;
export const send = rest.sign;
const { sign: { length } } = changes;
export { length };
export const { sign: { name: label } } = changes;`,
    "capabilities/ingestion/operations/load.ts": `const { sign } = await import("@friction/sources/changes");
export { sign };
export const result = sign(1);
const pending = import("@friction/sources/changes");
const { sign: submit } = await pending;
export { submit };`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toMatch(/save\.ts:4:.*Consume reviewed changes/);
  expect(result.output).toMatch(/save\.ts:5:.*Consume reviewed changes/);
  expect(result.output).toMatch(/load\.ts:2:.*Consume reviewed changes/);
  expect(result.output).toMatch(/save\.ts:10:.*Consume reviewed changes/);
  expect(result.output).toMatch(/load\.ts:6:.*Consume reviewed changes/);
  expect(result.output).not.toMatch(/save\.ts:(6|8|12|13):|load\.ts:3:/);
});

test("type, namespace, default and value exports respect the same restrictions", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...sourcePackage,
    ...capability("ingestion", ["sources"]),
    "capabilities/ingestion/operations/submit.ts": `import * as changes from "@friction/sources/changes";
export { changes };
export default changes.sign;
export const submit = changes.sign;`,
    "capabilities/sources/integrations/api.ts": "export default function send() { return 1; }",
    "capabilities/sources/operations/send.ts": `import send from "../integrations/api.ts";
export default send;`,
    "capabilities/sources/operations/types.ts": `import type { Table as Private } from "../persistence/schema.ts";
export type { Private as Row };
export type Alias = Private;`,
    "capabilities/workspaces/operations/locks.ts": exportedFunction,
    "capabilities/workspaces/index.ts":
      'import { sign } from "./operations/locks.ts";\nexport { sign };',
  });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toMatch(/types\.ts:2:.*Expose operations/);
  expect(result.output).toMatch(/types\.ts:3:.*Expose operations/);
  expect(result.output).toMatch(/send\.ts:2:.*Expose operations/);
  expect(result.output).toMatch(/workspaces\/index\.ts:2:.*Keep transaction helpers/);
  for (const line of [2, 3, 4]) {
    expect(result.output).toMatch(new RegExp(`submit\\.ts:${line}:.*Consume reviewed changes`));
  }
});

test("generic aliases and optional namespace access still forward restricted imports", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...sourcePackage,
    "capabilities/sources/persistence/model.ts":
      "export type Row<T> = { value: T }; export function save<T>(x: T) { return x; }",
    "capabilities/sources/operations/aliases.ts": `import { type Row, save } from "../persistence/model.ts";
import * as persistence from "../persistence/model.ts";
export type Item<T> = Row<T>;
export const write = save<number>;
export const create = persistence?.save;`,
  });
  assert.strictEqual(result.status, 1, result.output);
  for (const line of [3, 4, 5]) {
    expect(result.output).toMatch(new RegExp(`aliases\\.ts:${line}:.*Expose operations`));
  }
});

test("operations can call private implementations and forward public bindings", () => {
  const result = runInWorkspace(["check"], {
    ...sourcePackage,
    ...capability("ingestion", ["sources"]),
    "capabilities/ingestion/operations/submit.ts": `import { sign } from "@friction/sources/changes";
import { read } from "@friction/sources";
export const label = sign.name;
export type Identity<sign> = sign;
const submit = () => sign(read());
export { read as load, submit };
`,
  });
  assert.strictEqual(result.status, 0, result.output);
});

test("renaming a package cannot bypass the restrictions on its resolved files", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...sourcePackage,
    "capabilities/sources/package.json": fixtureManifest("repository", {
      "./changes": "./operations/changes.ts",
    }),
    "interfaces/cli/package.json": fixtureManifest("cli", {}, ["repository"]),
    "interfaces/cli/save.ts":
      'import { sign } from "@friction/repository/changes";\nexport const save = () => sign(1);',
  });
  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "save.ts", [1]);
});

test("renaming Access and Workspaces preserves the lock collaborators", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    "capabilities/access/package.json": fixtureManifest("identity", {
      "./locks": "./operations/locks.ts",
    }),
    "capabilities/access/operations/locks.ts": exportedFunction,
    "capabilities/workspaces/package.json": fixtureManifest(
      "projects",
      { "./locks": "./operations/locks.ts" },
      ["identity"],
    ),
    "capabilities/workspaces/operations/locks.ts": `import { sign } from "@friction/identity/locks";
export const lock = () => sign(1);`,
    ...capability("sources", ["projects"]),
    "capabilities/sources/operations/sources.ts": `import { lock } from "@friction/projects/locks";
export const write = () => lock();`,
    "interfaces/cli/package.json": fixtureManifest("cli", {}, ["identity", "projects"]),
    "interfaces/cli/start.ts": `import { sign } from "@friction/identity/locks";
import { lock } from "@friction/projects/locks";
export const start = () => sign(lock());`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "start.ts", [1, 2]);
  expect(result.output).not.toMatch(/operations\/(locks|sources)\.ts:/);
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
    "examples/demo/demo.ts": exportedFunction,
    "app/entrypoints/main.ts": exportedFunction,
    "evals/demo.ts": exportedFunction,
    "tools/demo.ts": exportedFunction,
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
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

function capability(name: string, dependencies: string[] = []) {
  const root = `capabilities/${name}`;
  const exports = {
    ".": "./index.ts",
    "./core": "./core/model.ts",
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
