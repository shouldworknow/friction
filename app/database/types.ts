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
import { getTableName } from "drizzle-orm";
import { Cli } from "kysely-codegen";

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
