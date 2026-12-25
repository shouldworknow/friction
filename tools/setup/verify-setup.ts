import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import manifest from "../../package.json" with { type: "json" };
import { verifyToolchain, verifyVitePlusPins } from "./toolchain.ts";

verifyToolchain(
  { node: readFileSync(".node-version", "utf8").trim(), packageManager: manifest.packageManager },
  {
    node: process.versions.node,
    pnpm: execFileSync("pnpm", ["--version"], { encoding: "utf8" }).trim(),
  },
);

verifyVitePlusPins(process.cwd());
