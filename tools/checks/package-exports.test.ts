import { globSync, readFileSync } from "node:fs";
import { matchesGlob } from "node:path";
import { expect, test } from "vite-plus/test";
import { z } from "zod";
import { restrictedExports, testHelperPatterns } from "../../boundaries.config.ts";

test.each(globSync("{app,capabilities/*,interfaces/*,foundations/*,examples/*}/package.json"))(
  "%s declares its public exports",
  (file) => {
    const manifest: unknown = JSON.parse(readFileSync(file, "utf8"));
    expect(() => checkPackageExports(manifest, file)).not.toThrow();
  },
);

test("a testing export must point to a test helper", () => {
  const manifest = { exports: { "./testing": "./helpers.ts" } };
  expect(() => checkPackageExports(manifest)).toThrow(/testing/);
});

test.each(["./testing.ts", "./testing.mts"])("%s cannot be exported as ./fixtures", (target) => {
  const manifest = { exports: { "./fixtures": target } };
  expect(() => checkPackageExports(manifest)).toThrow(/testing/);
});

test("a test helper cannot be the package entry point", () => {
  expect(() => checkPackageExports({ exports: "./testing.ts" })).toThrow(/testing/);
});

test("wildcard exports could expose private test helpers", () => {
  const manifest = { exports: { "./*": "./*.ts" } };
  expect(() => checkPackageExports(manifest)).toThrow(/explicit/);
});

test("a capability keeps private files out of its public exports", () => {
  const file = "capabilities/sources/package.json";
  for (const target of [
    "./persistence/query.ts",
    "./integrations/client.ts",
    "./tests/fixture.ts",
    "./ai/index.ts",
    "./operations/changes.ts",
    "./operations/removal.ts",
  ]) {
    expect(() => checkPackageExports({ exports: { ".": target } }, file)).toThrow(/Invalid export/);
  }
});

test("restricted capability exports cannot be published under another name", () => {
  const file = "capabilities/sources/package.json";
  const exports = {
    ".": "./index.ts",
    "./schema": "./persistence/schema.ts",
    "./changes": "./operations/changes.ts",
    "./removal": "./operations/removal.ts",
    "./ai": "./ai/index.ts",
  };
  expect(() => checkPackageExports({ exports }, file)).not.toThrow();
  for (const name of ["./schema", "./changes", "./removal", "./ai"] as const) {
    const alias = { ...exports, "./alias": exports[name] };
    expect(() => checkPackageExports({ exports: alias }, file)).toThrow(/Invalid export/);
  }
});

test("a restricted export belongs to one capability", () => {
  const manifest = { exports: { "./changes": "./operations/changes.ts" } };
  expect(() => checkPackageExports(manifest, "capabilities/access/package.json")).toThrow(
    /Invalid export/,
  );
});

test("Workspaces cannot publish the former Source and Record entry points", () => {
  for (const name of ["sources", "records"]) {
    const manifest = { exports: { [`./${name}`]: `./${name}.ts` } };
    expect(() => checkPackageExports(manifest, "capabilities/workspaces/package.json")).toThrow(
      /Invalid export/,
    );
  }
});

test("a testing export can point into the testing directory", () => {
  const manifest = { exports: { "./testing": "./testing/index.ts" } };
  expect(() => checkPackageExports(manifest)).not.toThrow();
});

// Node exposes every file in a package without an exports field.
const fileTarget = z.string().startsWith("./");
const packageManifest = z.object({
  exports: z.union([fileTarget, z.record(z.string(), fileTarget.nullable())]),
});

function checkPackageExports(manifest: unknown, file = "") {
  const { exports } = packageManifest.parse(manifest);
  const entries = typeof exports === "string" ? { ".": exports } : exports;

  for (const [subpath, target] of Object.entries(entries)) {
    if (target === null) continue;

    if (subpath.includes("*")) {
      throw new Error(
        `Declare explicit exports instead of ${subpath} to keep test helpers private.`,
      );
    }

    const isTestingExport = subpath === "./testing";
    if (isTestingExport !== isTestHelper(target)) {
      throw new Error(
        `Invalid export ${subpath} → ${target}. Pair ./testing with testing.ts or testing/.`,
      );
    }
    if (file.startsWith("capabilities/") && !isTestingExport) {
      checkCapabilityExport(file, subpath, target);
    }
  }
}

function checkCapabilityExport(file: string, subpath: string, target: string) {
  const entries = new Map([
    [".", "./index.ts"],
    ["./core", "./core/**"],
    ["./web", "./web/**"],
  ]);
  for (const entry of Object.values(restrictedExports)) {
    if (matchesGlob(file, `capabilities/${entry.owner}/package.json`)) {
      entries.set(`./${entry.subpath}`, `./${entry.target}`);
    }
  }
  const pattern = entries.get(subpath);
  if (!pattern || !matchesGlob(target, pattern)) {
    throw new Error(`Invalid export ${subpath} → ${target}. See docs/engineering/codebase.md.`);
  }
}

function isTestHelper(target: string) {
  const packagePath = target.slice("./".length);
  return testHelperPatterns.some((pattern) => matchesGlob(packagePath, pattern));
}
