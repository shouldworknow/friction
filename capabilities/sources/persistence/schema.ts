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
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * What finds, lists and counts Records. PostgreSQL derives these from the Record, so they can't
 * disagree with it. Reading them from `record` would unpack its whole payload each time, and
 * row-level security keeps JSON expressions out of index lookups.
 */
const facts = {
  kind: text()
    .generatedAlwaysAs(sql`record->>'kind'`)
    .notNull(),
  turn: bigint({ mode: "number" })
    .generatedAlwaysAs(sql`(record->>'turn')::bigint`)
    .notNull(),
  server: text().generatedAlwaysAs(sql`record->>'server'`),
  tool: text().generatedAlwaysAs(sql`record->>'tool'`),
  status: text().generatedAlwaysAs(sql`record->>'status'`),
  actionPosition: bigint("action_position", { mode: "number" }).generatedAlwaysAs(
    sql`(record->>'actionPosition')::bigint`,
  ),
  // Imports write every time as UTC in one format, so its text sorts by time.
  happenedAt: text("happened_at").generatedAlwaysAs(sql`record->>'timestamp'`),
  /** The size of the Record as text. */
  characters: bigint({ mode: "number" })
    .generatedAlwaysAs(sql`length(record::text)`)
    .notNull(),
};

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
      // Another spelling of a session's ID would import it twice.
      check(
        "workspace_sources_external_id_lowercase",
        sql`${sql.identifier(source.externalId.name)} = lower(${sql.identifier(source.externalId.name)})`,
      ),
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
      /** Nothing for a Record that was imported before Friction kept this. */
      importedAt: timestamp("imported_at", { withTimezone: true }),
      ...facts,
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
