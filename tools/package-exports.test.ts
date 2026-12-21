import { globSync, readFileSync } from "node:fs";
import { matchesGlob } from "node:path";
import { expect, test } from "vite-plus/test";
import { z } from "zod";
import { testHelperPatterns } from "../boundaries.config.ts";

test.each(globSync("{capabilities,examples}/*/package.json"))(
  "%s declares its public exports",
  (file) => {
    const manifest: unknown = JSON.parse(readFileSync(file, "utf8"));
    expect(() => checkPackageExports(manifest)).not.toThrow();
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

test("a testing export can point into the testing directory", () => {
  const manifest = { exports: { "./testing": "./testing/index.ts" } };
  expect(() => checkPackageExports(manifest)).not.toThrow();
});

// Node exposes every file in a package without an exports field.
const fileTarget = z.string().startsWith("./");
const packageManifest = z.object({
  exports: z.union([fileTarget, z.record(z.string(), fileTarget.nullable())]),
});

function checkPackageExports(manifest: unknown) {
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
  }
}

function isTestHelper(target: string) {
  const packagePath = target.slice("./".length);
  return testHelperPatterns.some((pattern) => matchesGlob(packagePath, pattern));
}
