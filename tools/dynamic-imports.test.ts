import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vite-plus/test";
import { z } from "zod";

const cli = fileURLToPath(import.meta.resolve("fallow/bin/fallow"));

function fallow(...args: string[]): unknown {
  const output = execFileSync(cli, [...args, "--format", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(output);
}

// Oxlint misses dynamic imports and Fallow's cycle rule skips type-only edges.
// Fallow's path query follows both. Let it resolve imports and find the return path.
function findCycles() {
  const { files } = z.object({ files: z.array(z.string()) }).parse(fallow("list", "--files"));
  const cycles: string[] = [];
  for (const file of files) {
    // Include comments between import and (. Only Fallow decides what is an import.
    if (!/\bimport\s*(?:\(|\/[/*])/.test(readFileSync(file, "utf8"))) continue;
    const { imports_from, imported_by } = z
      .object({
        imports_from: z.array(z.string()),
        imported_by: z.array(z.string()),
      })
      .parse(fallow("dead-code", "--trace-file", file));
    if (imported_by.length === 0) continue;
    for (const target of imports_from) {
      const { reachable, path } = z
        .object({ reachable: z.boolean(), path: z.array(z.object({ to: z.string() })) })
        .parse(fallow("trace", "--path", target, file));
      if (reachable) cycles.push([file, target, ...path.map((hop) => hop.to)].join(" → "));
    }
  }
  return cycles;
}

test("dynamic imports have no path back through types or values", () => {
  expect(
    findCycles(),
    "[imports/dynamic-cycle] Break the cycle by moving shared types to a separate module. Rerun vp test run tools/dynamic-imports.test.ts",
  ).toEqual([]);
});
