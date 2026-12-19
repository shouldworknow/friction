import { strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const read = (file: string) => readFileSync(file, "utf8").trim();
const { packageManager } = JSON.parse(read("package.json")) as { packageManager: string };
const pnpm = execFileSync("pnpm", ["--version"], { encoding: "utf8" }).trim();

strictEqual(process.versions.node, read(".node-version"), "Unexpected Node.js version");
strictEqual(`pnpm@${pnpm}`, packageManager, "Unexpected pnpm version");
