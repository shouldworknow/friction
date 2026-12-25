import { actingWorkspace, workspacePolicy } from "@friction/database/isolation";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  check,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export function defineSourceTables(
  workspaceId: AnyPgColumn<{ dataType: "string"; columnType: "PgUUID" }>,
) {
  const workspaceSources = pgTable(
    "workspace_sources",
    {
      id: text().primaryKey(),
      workspaceId: uuid("workspace_id")
        .notNull()
        .references(() => workspaceId),
      type: text().notNull(),
      externalId: text("external_id").notNull(),
    },
    (source) => [
      unique().on(source.workspaceId, source.type, source.externalId),
      workspacePolicy(sql`${source.workspaceId} = ${actingWorkspace}`),
    ],
  );

  const sourceRecords = pgTable(
    "source_records",
    {
      sourceId: text("source_id")
        .notNull()
        .references(() => workspaceSources.id, { onDelete: "cascade" }),
      position: bigint({ mode: "number" }).notNull(),
      record: jsonb().notNull(),
      importerVersion: text("importer_version").notNull(),
      redactionVersion: text("redaction_version").notNull(),
    },
    (record) => [
      primaryKey({ columns: [record.sourceId, record.position] }),
      check("source_records_position_positive", sql`${sql.identifier(record.position.name)} > 0`),
      // The subquery sees only the acting Workspace's Sources.
      workspacePolicy(
        sql`${record.sourceId} in (select ${workspaceSources.id} from ${workspaceSources})`,
      ),
    ],
  );
  return { workspaceSources, sourceRecords };
}
