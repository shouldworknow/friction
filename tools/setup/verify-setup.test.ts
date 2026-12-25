import { execFileSync } from "node:child_process";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { version as vitestVersion } from "vite-plus/test/node";
import { expect, test } from "vite-plus/test";
import { verifyToolchain, verifyVitePlusPins } from "./toolchain.ts";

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

test("the active tools satisfy the workspace pins", () => {
  expect(() => execFileSync(process.execPath, ["tools/setup/verify-setup.ts"])).not.toThrow();
});

function checkPins(setup: string, catalog: string) {
  using workspace = mkdtempDisposableSync(join(tmpdir(), "friction-setup-"));
  writeFileSync(join(workspace.path, "setup"), setup);
  writeFileSync(join(workspace.path, "pnpm-workspace.yaml"), catalog);

  verifyVitePlusPins(workspace.path);
}

test("reports the installer and catalog versions when only one Vite+ pin changes", () => {
  const catalog = `catalog:
  vite-plus: "1.20.0" # workspace version
`;

  expect(() => checkPins("export VP_VERSION=1.10.0", catalog)).toThrow(
    "[toolchain/vite-plus-pin] setup pins Vite+ 1.10.0, but pnpm-workspace.yaml pins vite-plus 1.20.0",
  );
});

test("reports the coverage pin and the Vitest version used by Vite+", () => {
  const catalog = `catalog:
  vite-plus: '1.20.0'
  "@vitest/coverage-v8": "5.0.0"
`;

  expect(() => checkPins('export VP_VERSION="1.20.0"', catalog)).toThrow(
    `[toolchain/vitest-coverage-pin] pnpm-workspace.yaml pins @vitest/coverage-v8 5.0.0, but Vite+ uses Vitest ${vitestVersion}`,
  );
});

test("identifies a missing installer pin", () => {
  expect(() => checkPins("# no export", "catalog: {}")).toThrow("VP_VERSION");
});

test("identifies a missing coverage pin", () => {
  expect(() => checkPins("export VP_VERSION=1.20.0", "catalog: { vite-plus: 1.20.0 }")).toThrow(
    "Missing @vitest/coverage-v8",
  );
});
