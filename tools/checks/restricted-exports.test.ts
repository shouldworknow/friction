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

const sourcePackage = {
  "capabilities/sources/package.json": fixtureManifest("sources", {
    ".": "./index.ts",
    "./ai": "./ai/index.ts",
    "./changes": "./operations/changes.ts",
    "./removal": "./operations/removal.ts",
    "./schema": "./persistence/schema.ts",
  }),
  "capabilities/sources/index.ts": 'export { read } from "./operations/read.ts";\n',
  "capabilities/sources/ai/index.ts": 'export { read } from "../operations/read.ts";\n',
  "capabilities/sources/operations/read.ts":
    'import { sign } from "../persistence/query.ts";\nexport const read = () => sign(1);\n',
  "capabilities/sources/operations/changes.ts": sign,
  "capabilities/sources/operations/removal.ts": "export const removeSource = () => true;\n",
  "capabilities/sources/persistence/query.ts": sign,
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

test("Investigations and Sources' own test helper can remove a Source", () => {
  const result = runInWorkspace(["check"], {
    ...sourcePackage,
    ...capability("investigations", ["sources"]),
    "capabilities/investigations/operations/source-removal.ts":
      'import { removeSource } from "@friction/sources/removal";\nexport const remove = () => removeSource();\n',
    "capabilities/sources/testing.ts": 'export { removeSource } from "./operations/removal.ts";\n',
  });

  assert.strictEqual(result.status, 0, result.output);
});

test("nothing else can remove a Source without saying which Findings still cite it", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    ...sourcePackage,
    "interfaces/cli/package.json": fixtureManifest("cli", {}, ["sources"]),
    "interfaces/cli/remove.ts": `import { removeSource } from "@friction/sources/removal";
export const remove = () => removeSource();
export const load = () => import("@friction/sources/removal");`,
    "app/package.json": fixtureManifest("app", {}, ["sources"]),
    "app/tests/remove.test.ts": 'export { removeSource } from "@friction/sources/removal";',
    ...capability("investigations", ["sources"]),
    "capabilities/investigations/operations/other.ts": `import { removeSource } from "@friction/sources/removal";
export const remove = () => removeSource();`,
    "capabilities/investigations/operations/source-removal.ts":
      'export { removeSource } from "@friction/sources/removal";',
    "capabilities/sources/index.ts": 'export { removeSource } from "./operations/removal.ts";',
    "capabilities/sources/ai/tool.ts": `import { removeSource } from "../operations/removal.ts";
export const remove = () => removeSource();`,
    "capabilities/sources/operations/leak.ts": 'export * from "./removal.ts";',
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "cli/remove.ts", [1, 3]);
  expect(result.output).toMatch(/cli\/remove\.ts:1:.*Use its removeSourceAndInvestigations/);
  expectBoundaryErrors(result.output, "remove.test.ts", [1]);
  expectBoundaryErrors(result.output, "other.ts", [1]);
  expectBoundaryErrors(result.output, "source-removal.ts", [1]);
  expectBoundaryErrors(result.output, "sources/index.ts", [1]);
  expectBoundaryErrors(result.output, "tool.ts", [1]);
  expectBoundaryErrors(result.output, "leak.ts", [1]);
});

test("an interface cannot choose how Access verifies credentials", () => {
  const result = runInWorkspace(["lint", "--format", "unix"], {
    "capabilities/access/package.json": fixtureManifest("access", {
      "./assembly": "./operations/access.ts",
    }),
    "capabilities/access/operations/access.ts": sign,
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
    "capabilities/access/operations/locks.ts": sign,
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

test("only evaluations can run a coding agent themselves", () => {
  const consume = `import { sign } from "@friction/analysis/coding-agents";
export const run = () => sign(1);`;
  const result = runInWorkspace(["lint", "--format", "unix"], {
    "capabilities/analysis/package.json": fixtureManifest("analysis", {
      ".": "./index.ts",
      "./coding-agents": "./integrations/coding-agents.ts",
    }),
    "capabilities/analysis/integrations/coding-agents.ts": sign,
    "capabilities/analysis/index.ts": 'export { sign } from "./integrations/coding-agents.ts";',
    "evals/package.json": fixtureManifest("evals", {}, ["analysis"]),
    "evals/investigation/investigate.ts": consume,
    "interfaces/cli/package.json": fixtureManifest("cli", {}, ["analysis"]),
    "interfaces/cli/start.ts": consume,
    ...capability("other", ["analysis"]),
    "capabilities/other/operations/run.ts": consume,
    "examples/notes/package.json": fixtureManifest("notes", {}, ["analysis"]),
    "examples/notes/explore.ts": consume,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "analysis/index.ts", [1]);
  for (const file of ["start", "run", "explore"]) {
    expectBoundaryErrors(result.output, `${file}.ts`, [1]);
  }
  expect(result.output).not.toMatch(/investigate\.ts:/);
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
    "capabilities/sources/integrations/import.ts": sign,
    "capabilities/sources/ai/tool.ts": 'export { sign } from "../persistence/query.ts";',
    "capabilities/sources/web/view.ts": 'export { sign } from "../integrations/import.ts";',
    "capabilities/sources/web/actions.ts": 'export { read } from "../ai/index.ts";',
    "capabilities/sources/persistence/db.ts": 'export { read } from "../operations/read.ts";',
    "capabilities/sources/integrations/client.ts": 'export { read } from "../index.ts";',
    "capabilities/sources/operations/catalog.ts": 'export { read } from "../ai/index.ts";',
    "capabilities/sources/tests/fixture.ts": sign,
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
    "capabilities/sources/integrations/client.ts": sign,
    "capabilities/sources/public.ts": `export { sign as query } from "./persistence/query.ts";
export { sign as send } from "./integrations/client.ts";
export { read } from "./ai/index.ts";`,
    "capabilities/sources/index.ts": 'export * from "./public.ts";',
    "capabilities/access/package.json": fixtureManifest("access", "./index.ts"),
    "capabilities/access/operations/locks.ts": sign,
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
    "capabilities/workspaces/operations/locks.ts": sign,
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
    "capabilities/access/operations/locks.ts": sign,
    "capabilities/workspaces/package.json": fixtureManifest(
      "projects",
      { "./locks": "./operations/locks.ts" },
      ["identity"],
    ),
    "capabilities/workspaces/operations/locks.ts": `import { sign } from "@friction/identity/locks";
export const lock = () => sign(1);`,
    ...capability("sources", ["projects"]),
    "capabilities/sources/operations/removal.ts": `import { lock } from "@friction/projects/locks";
export const write = () => lock();`,
    "interfaces/cli/package.json": fixtureManifest("cli", {}, ["identity", "projects"]),
    "interfaces/cli/start.ts": `import { sign } from "@friction/identity/locks";
import { lock } from "@friction/projects/locks";
export const start = () => sign(lock());`,
  });

  assert.strictEqual(result.status, 1, result.output);
  expectBoundaryErrors(result.output, "start.ts", [1, 2]);
  expect(result.output).not.toMatch(/operations\/(locks|removal)\.ts:/);
});
