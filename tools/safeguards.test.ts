import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  globSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, matchesGlob, resolve } from "node:path";
import { assert, expect, test, vi } from "vite-plus/test";
import { z } from "zod";
import { testHelperPatterns } from "../boundaries.config.ts";
import project from "../package.json" with { type: "json" };

// Let the subprocess report its own timeout first on cold CI workers.
vi.setConfig({ testTimeout: 20_000 });

const workspacePackage = z.object({
  name: z.string(),
  dependencies: z.record(z.string(), z.string()).optional(),
  devDependencies: z.record(z.string(), z.string()).optional(),
});

// Model pnpm's package-local links, including deliberately cyclic fixtures.
function linkWorkspacePackages(cwd: string, files: Record<string, string>) {
  const packages = new Map<string, { root: string; dependencies: string[] }>();
  for (const [file, contents] of Object.entries(files)) {
    if (!file.endsWith("/package.json")) continue;
    const manifest = workspacePackage.parse(JSON.parse(contents));
    packages.set(manifest.name, {
      root: join(cwd, dirname(file)),
      dependencies: Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }),
    });
  }
  for (const { root, dependencies } of packages.values()) {
    for (const name of dependencies) {
      const target = packages.get(name);
      if (!target) continue;
      const link = join(root, "node_modules", name);
      mkdirSync(dirname(link), { recursive: true });
      symlinkSync(target.root, link, "dir");
    }
  }
}

function run(args: string[], files: Record<string, string>) {
  using temp = mkdtempDisposableSync(join(tmpdir(), "friction-safeguards-"));
  const cwd = join(temp.path, "workspace");

  // Keep installed packages available to Node and outside the directory scanned by vp check.
  symlinkSync(resolve("node_modules"), join(temp.path, "node_modules"), "dir");
  for (const file of [
    ".gitignore",
    ".node-version",
    "package.json",
    "pnpm-workspace.yaml",
    "vite.config.ts",
    "boundaries.config.ts",
    "tsconfig.json",
    "tools/tsconfig.json",
    "examples/tsconfig.json",
    "evals/tsconfig.json",
  ]) {
    const path = join(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    copyFileSync(file, path);
  }

  for (const [file, contents] of Object.entries(files)) {
    const path = join(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  }
  if (args[0] === "install") {
    // The lockfile lets pnpm resolve its pinned version offline.
    copyFileSync("pnpm-lock.yaml", join(cwd, "pnpm-lock.yaml"));
  } else {
    linkWorkspacePackages(cwd, files);
  }

  const result = spawnSync("vp", args, {
    cwd,
    encoding: "utf8",
    timeout: 15_000,
    // Exercise the local .only policy even on CI, where Vitest rejects focus by default.
    env: {
      PATH: [resolve("node_modules/.bin"), process.env["PATH"]].join(delimiter),
      HOME: process.env["HOME"],
      VP_HOME: process.env["VP_HOME"],
      TMPDIR: process.env["TMPDIR"],
    },
  });
  if (result.error) throw result.error;

  for (const [file, contents] of Object.entries(files)) {
    assert.strictEqual(readFileSync(join(cwd, file), "utf8"), contents, file);
  }
  return { status: result.status, output: result.stdout + result.stderr };
}

function verify(files: Record<string, string>) {
  return run(["run", "verify"], files);
}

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
  const result = verify(covered);
  assert.strictEqual(result.status, 0, result.output);
});

test("a failing assertion fails verification even with full coverage", () => {
  const result = verify({
    ...covered,
    "tools/sign.ts": sign.replace(" : 1", " : 2"),
  });

  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("AssertionError");
  expect(result.output).toContain("tools/sign.test.ts");
});

test("unimported files in every source area count toward all four coverage thresholds", () => {
  const result = verify({
    ...covered,
    "capabilities/analysis/missed.ts": sign,
    "capabilities/analysis/core/missed.ts": sign,
    "evals/analysis/missed.ts": sign,
    "examples/harbor/analysis/missed.ts": sign,
    "examples/harbor/server/src/missed.ts": sign,
    "tools/missed.ts": sign,
  });

  assert.strictEqual(result.status, 1, result.output);
  // One of seven identical modules runs. Omitting a source area or depth changes the percentage.
  for (const metric of ["lines", "branches", "functions", "statements"]) {
    expect(result.output).toContain(
      `Coverage for ${metric} (14.28%) does not meet global threshold (90%)`,
    );
  }
});

test("verification reports formatting mistakes without fixing them", () => {
  const result = verify({ ...covered, "tools/sign.ts": sign.replace(" = ", "=") });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("Formatting issues found");
  expect(result.output).toContain("tools/sign.ts");
});

test("static checks accept safe reads, exhaustive switches and awaited promises", () => {
  const result = run(["check"], {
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
  const result = verify({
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
  const result = verify({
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
  const result = run(["test", "run"], {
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
  const result = run(["lint"], functionsAtLimit(0));
  assert.strictEqual(result.status, 0, result.output);
});

test("lint rejects one extra decision, nesting level or line of code", () => {
  const result = run(["lint"], functionsAtLimit(1));
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("eslint(complexity)");
  expect(result.output).toContain("eslint(max-depth)");
  expect(result.output).toContain("eslint(max-lines-per-function)");
});

test("lint rejects cycles through types as well as values", () => {
  const result = run(["lint", "--format", "unix"], {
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
  const result = verify({
    "tools/dynamic-imports.test.ts": readFileSync("tools/dynamic-imports.test.ts", "utf8"),
    "capabilities/one/a.test.ts": `import { expect, test } from "vite-plus/test";
import { load } from "./a.ts";

test("load", async () => expect((await load()).b).toBe(""));
`,
    "capabilities/one/a.ts":
      'export type A = string;\nexport const load = () => import("./b.ts");\n',
    "capabilities/one/b.ts": 'import type { A } from "./a.ts";\nexport const b: A = "";\n',
  });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("[imports/dynamic-cycle]");
  expect(result.output).toContain(
    "capabilities/one/a.ts → capabilities/one/b.ts → capabilities/one/a.ts",
  );
});

// Without an exports field, Node exposes every file in a package.
// Require direct targets so lint and consumers agree on which file an export exposes.
function checkExports(manifest: unknown) {
  const entry = z.string().startsWith("./");
  const { exports } = z
    .object({
      exports: z.union([entry, z.record(z.string(), entry.nullable())]),
    })
    .parse(manifest);
  const entries = typeof exports === "string" ? { ".": exports } : exports;
  for (const [subpath, target] of Object.entries(entries)) {
    if (target === null) continue;
    if (subpath.includes("*")) {
      throw new Error(
        `Declare explicit exports instead of ${subpath} to keep test helpers private.`,
      );
    }
    const packagePath = target.slice("./".length);
    const helper = testHelperPatterns.some((pattern) => matchesGlob(packagePath, pattern));
    if (helper !== (subpath === "./testing")) {
      throw new Error(
        `Invalid export ${subpath} → ${target}. Pair ./testing with testing.ts or testing/.`,
      );
    }
  }
}

test.each(globSync("{capabilities,examples}/*/package.json"))(
  "%s declares its public exports",
  (file) => expect(() => checkExports(JSON.parse(readFileSync(file, "utf8")))).not.toThrow(),
);

test("only ./testing exposes test helpers and it must point at test code", () => {
  expect(() => checkExports({ exports: { "./testing": "./helpers.ts" } })).toThrow(/testing/);
  expect(() => checkExports({ exports: { "./fixtures": "./testing.ts" } })).toThrow(/testing/);
  expect(() => checkExports({ exports: { "./fixtures": "./testing.mts" } })).toThrow(/testing/);
  expect(() => checkExports({ exports: { "./*": "./*.ts" } })).toThrow(/explicit/);
  expect(() => checkExports({ exports: "./testing.ts" })).toThrow(/testing/);
  expect(() => checkExports({ exports: { "./testing": "./testing/index.ts" } })).not.toThrow();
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
  return {
    [`${root}/package.json`]: fixtureManifest(
      name,
      {
        ".": "./index.ts",
        "./model": "./core/model.ts",
        "./testing": "./testing.ts",
      },
      dependencies,
    ),
    [`${root}/index.ts`]: "export const run = () => 1;\n",
    [`${root}/core/model.ts`]: 'export type Id = string;\nexport const empty = "";\n',
    [`${root}/testing.ts`]: "export const sample = 1;\n",
  };
}

test("fixtures resolve workspace packages only for consumers that declare them", () => {
  const result = run(["lint", "--format", "unix"], {
    ...capability("one"),
    ...capability("two"),
    "capabilities/two/index.ts": 'export { run } from "@friction/one";',
  });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toMatch(/two\/index\.ts:.*typescript\(TS2307\)/);
});

test("installation rejects package cycles through test dependencies", () => {
  const result = run(["install", "--offline", "--ignore-scripts", "--lockfile-only"], {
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
  const result = verify({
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

test("capabilities, examples and evaluations can use public package exports", () => {
  const result = run(["check"], {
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

function expectBoundaryErrors(output: string, file: string, lines: number[]) {
  const diagnostics = output
    .split("\n")
    .filter((line) => line.includes("boundaries(dependencies)"));
  for (const line of lines) {
    expect(diagnostics).toContainEqual(expect.stringContaining(`${file}:${line}:`));
  }
}

test("package boundaries apply to tests, re-exports, types and dynamic imports", () => {
  const result = run(["lint", "--format", "unix"], {
    ...capability("one"),
    ...capability("two", ["one", "demo"]),
    "examples/demo/package.json": fixtureManifest("demo", "./demo.ts"),
    "examples/demo/demo.ts": sign,
    "evals/demo.ts": sign,
    "tools/demo.ts": sign,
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
  const result = run(["lint", "--format", "unix"], {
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
  const result = run(["check"], {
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
  const result = run(["lint", "--format", "unix"], {
    ...capability("one"),
    ...capability("two", ["one"]),
    "capabilities/two/testing/nested.ts": sign,
    "capabilities/two/model.test.ts": sign,
    "examples/demo/package.json":
      '{"name":"@friction/demo","exports":{"./testing":"./helpers.ts"}}',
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
