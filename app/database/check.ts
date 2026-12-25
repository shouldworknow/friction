import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import type { DrizzleSnapshotJSON } from "drizzle-kit/api";
import { Client } from "pg";
import * as schema from "./schema.ts";
import { databaseTypes } from "./types.ts";

// Drizzle Kit 0.31's pushSchema drops the parameters when inspecting composite primary keys.
function inspect(url: string) {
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
  return readFileSync(join(output.path, "meta", "0000_snapshot.json"), "utf8");
}

// PostgreSQL rewrites the expressions in policies and constraints. Create the declared schema in
// its own database, so that both sides of the comparison are rewritten.
async function inspectDeclared(url: string) {
  const declared = new URL(url);
  declared.pathname = "/friction_declared";
  await execute(url, ["create database friction_declared"]);
  await execute(
    declared.href,
    await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema)),
  );
  return inspect(declared.href);
}

async function schemaChanges(url: string) {
  const declared = await inspectDeclared(url);
  return generateMigration(
    JSON.parse(inspect(url)) as DrizzleSnapshotJSON,
    JSON.parse(declared) as DrizzleSnapshotJSON,
  );
}

async function execute(url: string, statements: string[]) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    for (const statement of statements) await client.query(statement);
  } finally {
    await client.end();
  }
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
    `Regenerate ${path} with vp run db:types.`,
  );
}
