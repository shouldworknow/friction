import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, test } from "vite-plus/test";
import { z } from "zod";

// Oxlint misses dynamic imports and Fallow's cycle rule skips type-only imports.
// Fallow's path query follows both.
test("dynamic imports have no path back through types or values", async () => {
  expect(
    await findImportCycles(),
    "[imports/dynamic-cycle] Break the cycle by moving shared types to a separate module. Rerun vp test run tools/checks/dynamic-imports.test.ts",
  ).toEqual([]);
}, 20_000);

async function findImportCycles() {
  const sources = await filesWithPossibleDynamicImports();
  return (await Promise.all(sources.map(importCyclesOf))).flat();
}

async function importCyclesOf(source: string) {
  const { imports, importers } = await dependenciesOf(source);
  if (importers.length === 0) return [];

  const pathsBack = await Promise.all(imports.map((target) => importPath(target, source)));
  return pathsBack
    .filter((path) => path !== undefined)
    .map((path) => [source, ...path].join(" → "));
}

async function filesWithPossibleDynamicImports() {
  const { files } = z
    .object({ files: z.array(z.string()) })
    .parse(await fallow("project", "info", "--files"));

  // A comment can separate the import keyword from the opening parenthesis.
  const possibleDynamicImport = /\bimport\s*(?:\(|\/[/*])/;
  return files.filter((file) => possibleDynamicImport.test(readFileSync(file, "utf8")));
}

async function dependenciesOf(file: string) {
  const trace = z.object({
    imports_from: z.array(z.string()),
    imported_by: z.array(z.string()),
  });

  const result = trace.parse(await fallow("dead-code", "--trace-file", file));
  return { imports: result.imports_from, importers: result.imported_by };
}

async function importPath(from: string, to: string) {
  const trace = z.object({
    reachable: z.boolean(),
    path: z.array(z.object({ to: z.string() })),
  });

  const { reachable, path } = trace.parse(await fallow("trace", "--path", from, to));
  return reachable ? [from, ...path.map((hop) => hop.to)] : undefined;
}

const cli = fileURLToPath(import.meta.resolve("fallow/bin/fallow"));

const run = promisify(execFile);

async function fallow(...args: string[]): Promise<unknown> {
  const { stdout } = await run(cli, [...args, "--format", "json"], { maxBuffer: Infinity });
  return JSON.parse(stdout);
}
