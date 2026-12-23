import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import type { DrizzleSnapshotJSON } from "drizzle-kit/api";
import * as schema from "./schema.ts";
import { databaseTypes } from "./types.ts";

// Drizzle Kit 0.31's pushSchema drops the parameters when inspecting composite primary keys.
function schemaChanges(url: string) {
  using output = mkdtempDisposableSync(join(tmpdir(), "friction-schema-"));
  execFileSync(
    "vp",
    [
      "exec",
      "drizzle-kit",
      "pull",
      "--dialect",
      "postgresql",
      "--out",
      output.path,
      "--tablesFilter",
      "!workspace_migrations",
      "--url",
      url,
    ],
    { cwd: import.meta.dirname },
  );
  const snapshot = readFileSync(join(output.path, "meta", "0000_snapshot.json"), "utf8");
  return generateMigration(
    JSON.parse(snapshot) as DrizzleSnapshotJSON,
    generateDrizzleJson(schema),
  );
}

const url = process.env["FRICTION_TEST_DATABASE_URL"];
if (!url) throw new Error("Run vp run db:check to verify a disposable database.");
assert.deepStrictEqual(
  await schemaChanges(url),
  [],
  "Migrations disagree with the application schema.",
);
for await (const { path, contents } of databaseTypes(url)) {
  assert.strictEqual(
    readFileSync(path, "utf8"),
    contents,
    "Regenerate " + path + " with vp run db:types.",
  );
}
