import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import manifest from "../package.json" with { type: "json" };
import {
  parseCatalogVersion,
  parseSetupVitePlusVersion,
  verifyToolchain,
  verifyVitePlusPins,
} from "./toolchain.ts";

function resolveVitestVersion(): string {
  const rootRequire = createRequire(import.meta.url);
  const vitePlusRequire = createRequire(rootRequire.resolve("vite-plus/package.json"));
  const raw: unknown = JSON.parse(
    readFileSync(vitePlusRequire.resolve("vitest/package.json"), "utf8"),
  );
  if (
    typeof raw === "object" &&
    raw !== null &&
    "version" in raw &&
    typeof raw.version === "string"
  ) {
    return raw.version;
  }
  throw new Error("Could not read Vitest version from vite-plus dependencies.");
}

verifyToolchain(
  { node: readFileSync(".node-version", "utf8").trim(), packageManager: manifest.packageManager },
  {
    node: process.versions.node,
    pnpm: execFileSync("pnpm", ["--version"], { encoding: "utf8" }).trim(),
  },
);

const workspace = readFileSync("pnpm-workspace.yaml", "utf8");
verifyVitePlusPins({
  setup: parseSetupVitePlusVersion(readFileSync("setup", "utf8")),
  catalog: parseCatalogVersion(workspace, "vite-plus"),
  coverage: parseCatalogVersion(workspace, "@vitest/coverage-v8"),
  vitest: resolveVitestVersion(),
});
