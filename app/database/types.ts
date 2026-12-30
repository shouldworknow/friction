import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import * as workspaces from "@friction/workspaces/schema";
import {
  investigationComparisons,
  investigationFindings,
  investigations,
  investigationSources,
  sourceRecords,
  workspaceGrants,
  workspaceSources,
} from "./schema.ts";
import { getTableColumns, getTableName } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { Cli, ColumnTypeNode, RawExpressionNode } from "kysely-codegen";

export const tableOwners = {
  workspaces: Object.values(workspaces),
  access: [workspaceGrants],
  sources: [workspaceSources, sourceRecords],
  investigations: [
    investigations,
    investigationSources,
    investigationFindings,
    investigationComparisons,
  ],
};

// The driver reads a bigint as text too.
const readAsText = new Set(["PgText", "PgBigInt53"]);

const text = new RawExpressionNode("string");
const never = new RawExpressionNode("never");

/**
 * PostgreSQL refuses a value for a column that it derives, so writing one shouldn't compile. Null
 * still does for a column that can be empty, because the generator adds it outside this type.
 */
function derivedColumns(tables: PgTable[]) {
  const derived = tables.flatMap((table) =>
    Object.values(getTableColumns(table)).filter((column) => column.generated !== undefined),
  );
  return Object.fromEntries(
    derived.map((column) => {
      if (!readAsText.has(column.columnType)) throw new Error(`Say how ${column.name} is read.`);
      return [
        `${getTableName(column.table)}.${column.name}`,
        new ColumnTypeNode(text, never, never),
      ];
    }),
  );
}

export async function* databaseTypes(url: string) {
  for (const [owner, tables] of Object.entries(tableOwners)) {
    const path = join(
      import.meta.dirname,
      "../../capabilities",
      owner,
      "persistence/database.d.ts",
    );
    const names = tables.map((table) => getTableName(table));
    const generated = await new Cli().generate({
      dialect: "postgres",
      url,
      includePattern: names.length === 1 ? `public.${names[0]}` : `public.{${names.join(",")}}`,
      outFile: null,
      overrides: { columns: derivedColumns(tables) },
      logLevel: "silent",
    });
    const contents = execFileSync("vp", ["fmt", "--stdin-filepath", path], {
      input: generated,
      encoding: "utf8",
    });
    yield { path, contents };
  }
}

if (import.meta.main) {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("Set DATABASE_URL to the migrated development database.");
  for await (const { path, contents } of databaseTypes(url)) writeFileSync(path, contents);
}
