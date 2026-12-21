import { expect, test } from "vite-plus/test";
import {
  parseCatalogVersion,
  parseSetupVitePlusVersion,
  verifyToolchain,
  verifyVitePlusPins,
} from "./toolchain.ts";

const pins = { node: "26.0.0", packageManager: "pnpm@12.0.0" };

test("accepts the pinned Node.js and pnpm versions", () => {
  expect(() => verifyToolchain(pins, { node: "26.0.0", pnpm: "12.0.0" })).not.toThrow();
});

test("reports the required and active Node.js versions", () => {
  expect(() => verifyToolchain(pins, { node: "24.0.0", pnpm: "12.0.0" })).toThrow(
    "Expected Node.js 26.0.0, found 24.0.0",
  );
});

test("reports the required and active package managers", () => {
  expect(() => verifyToolchain(pins, { node: "26.0.0", pnpm: "11.0.0" })).toThrow(
    "Expected pnpm@12.0.0, found pnpm@11.0.0",
  );
});

test("parses VP_VERSION from setup", () => {
  expect(parseSetupVitePlusVersion("install_vite_plus() {\n  export VP_VERSION=1.11.1\n}\n")).toBe(
    "1.11.1",
  );
  expect(() => parseSetupVitePlusVersion("echo hello\n")).toThrow("Could not find VP_VERSION");
});

test("parses quoted and unquoted entries from the pnpm catalog", () => {
  const workspace = [
    "catalog:",
    '  "@vitest/coverage-v8": 5.1.2',
    "  vite-plus: 1.11.1",
    "",
    "catalogMode: strict",
    "  other: 9.9.9",
  ].join("\n");

  expect(parseCatalogVersion(workspace, "vite-plus")).toBe("1.11.1");
  expect(parseCatalogVersion(workspace, "@vitest/coverage-v8")).toBe("5.1.2");
  expect(() => parseCatalogVersion(workspace, "other")).toThrow(
    'Could not find "other" in pnpm-workspace.yaml catalog',
  );
});

test("accepts matching Vite+ and @vitest/coverage-v8 pins", () => {
  expect(() =>
    verifyVitePlusPins({ setup: "1.11.1", catalog: "1.11.1", coverage: "5.1.2", vitest: "5.1.2" }),
  ).not.toThrow();
});

test("reports mismatched Vite+ versions between setup and catalog", () => {
  expect(() =>
    verifyVitePlusPins({ setup: "1.10.0", catalog: "1.11.1", coverage: "5.1.2", vitest: "5.1.2" }),
  ).toThrow("[toolchain/vite-plus-pin]");
});

test("reports mismatched @vitest/coverage-v8 and Vitest versions", () => {
  expect(() =>
    verifyVitePlusPins({ setup: "1.11.1", catalog: "1.11.1", coverage: "5.1.0", vitest: "5.1.2" }),
  ).toThrow("[toolchain/vitest-coverage-pin]");
});

test("the active tools satisfy the workspace pins", async () => {
  await expect(import("./verify-setup.ts")).resolves.toBeDefined();
});
