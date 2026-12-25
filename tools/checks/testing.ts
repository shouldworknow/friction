import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, relative, resolve } from "node:path";
import { z } from "zod";

type Files = Record<string, string>;

export function verifyWorkspace(files: Files) {
  return runInWorkspace(["run", "verify"], files);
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
