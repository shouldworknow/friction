import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, relative, resolve } from "node:path";
import { expect } from "vite-plus/test";
import { z } from "zod";

type Files = Record<string, string>;

export function verifyWorkspace(files: Files) {
  return runInWorkspace(["run", "verify:all"], files);
}

export function runInWorkspace(args: string[], files: Files) {
  using temp = mkdtempDisposableSync(join(tmpdir(), "friction-safeguards-"));
  const cwd = prepareWorkspace(temp.path, files);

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

function prepareWorkspace(parent: string, files: Files) {
  const cwd = join(parent, "workspace");

  // Keep installed packages available to Node and outside the directory scanned by vp check.
  symlinkSync(resolve("node_modules"), join(parent, "node_modules"), "dir");

  for (const file of [
    ".fallowrc.jsonc",
    ".gitignore",
    ".node-version",
    "package.json",
    "pnpm-workspace.yaml",
    "vite.config.ts",
    "boundaries.config.ts",
    "boundaries.plugin.ts",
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

  return cwd;
}

const workspacePackage = z.object({
  name: z.string(),
  dependencies: z.record(z.string(), z.string()).optional(),
  devDependencies: z.record(z.string(), z.string()).optional(),
});

// Model pnpm's package-local links, including deliberately cyclic fixtures. A fixture
// in the same directory as a real package can use the dependencies installed there.
function linkWorkspacePackages(cwd: string, files: Files) {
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
      const installed = resolve(relative(cwd, root), "node_modules", name);
      const target = packages.get(name)?.root ?? (existsSync(installed) ? installed : undefined);
      if (!target) continue;

      const link = join(root, "node_modules", name);
      mkdirSync(dirname(link), { recursive: true });
      symlinkSync(target, link, "dir");
    }
  }
}

export const sign = "export const sign = (n: number) => (n < 0 ? -1 : 1);\n";

export const covered = {
  "tools/sign.ts": sign,
  "tools/sign.test.ts": `import { expect, test } from "vite-plus/test";
import { sign } from "./sign.ts";

test("sign", () => {
  expect(sign(-1)).toBe(-1);
  expect(sign(1)).toBe(1);
});
`,
};

// Enough tested branches to keep average coverage above 90% when one function goes untested.
export const wellTested = {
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

export function fixtureManifest(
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

export function capability(name: string, dependencies: string[] = []) {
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

export function expectBoundaryErrors(output: string, file: string, lines: number[]) {
  const diagnostics = output
    .split("\n")
    .filter((line) => line.includes("boundaries(dependencies)"));

  for (const line of lines) {
    expect(diagnostics).toContainEqual(expect.stringContaining(`${file}:${line}:`));
  }
}

/** A temporary Git repository whose first commit holds these files. */
export function repositoryWith(files: string[]) {
  const temporary = mkdtempDisposableSync(join(tmpdir(), "friction-repository-"));
  const cwd = temporary.path;
  const git = (...args: string[]) => execFileSync("git", args, { cwd });
  const write = (file: string, contents: string) => {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), contents);
  };
  const commit = () => {
    git("add", "--all");
    git("-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "--quiet", "-mTest");
  };

  git("init", "--quiet");
  for (const file of files) write(file, `The original ${file}`);
  commit();

  return {
    path: cwd,
    git,
    write,
    commit,
    move: (from: string, to: string) => {
      mkdirSync(dirname(join(cwd, to)), { recursive: true });
      renameSync(join(cwd, from), join(cwd, to));
    },
    [Symbol.dispose]: () => temporary.remove(),
  };
}
