import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vite-plus/test";
import { z } from "zod";

// Oxlint misses dynamic imports and Fallow's cycle rule skips type-only imports.
// Fallow's path query follows both.
test("dynamic imports have no path back through types or values", () => {
  expect(
    findImportCycles(),
    "[imports/dynamic-cycle] Break the cycle by moving shared types to a separate module. Rerun vp test run tools/checks/dynamic-imports.test.ts",
  ).toEqual([]);
}, 20_000);

function findImportCycles() {
  const cycles: string[] = [];

  for (const source of filesWithPossibleDynamicImports()) {
    const { imports, importers } = dependenciesOf(source);
    if (importers.length === 0) continue;

    for (const target of imports) {
      const pathBack = importPath(target, source);
      if (pathBack) cycles.push([source, ...pathBack].join(" → "));
    }
  }

  return cycles;
}

function filesWithPossibleDynamicImports() {
  const { files } = z
    .object({ files: z.array(z.string()) })
    .parse(fallow("project", "info", "--files"));

  // A comment can separate the import keyword from the opening parenthesis.
  const possibleDynamicImport = /\bimport\s*(?:\(|\/[/*])/;
  return files.filter((file) => possibleDynamicImport.test(readFileSync(file, "utf8")));
}

function dependenciesOf(file: string) {
  const trace = z.object({
    imports_from: z.array(z.string()),
    imported_by: z.array(z.string()),
  });

  const result = trace.parse(fallow("dead-code", "--trace-file", file));
  return { imports: result.imports_from, importers: result.imported_by };
}

function importPath(from: string, to: string) {
  const trace = z.object({
    reachable: z.boolean(),
    path: z.array(z.object({ to: z.string() })),
  });

  const { reachable, path } = trace.parse(fallow("trace", "--path", from, to));
  return reachable ? [from, ...path.map((hop) => hop.to)] : undefined;
}

const cli = fileURLToPath(import.meta.resolve("fallow/bin/fallow"));

function fallow(...args: string[]): unknown {
  const output = execFileSync(cli, [...args, "--format", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(output);
}
