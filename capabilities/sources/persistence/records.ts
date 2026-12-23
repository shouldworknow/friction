import { Effect, Schema } from "effect";
import { sql } from "kysely";
import { identity } from "./catalog.ts";
import { db, query } from "./query.ts";
import { RedactedRecord } from "../core/source.ts";
import type { Located } from "../core/records.ts";

function workspaceRecords(workspaceId: string) {
  return db
    .selectFrom("workspace_sources")
    .innerJoin("source_records", "source_id", "workspace_sources.id")
    .where("workspace_id", "=", workspaceId);
}

// Index only the fields needed for selection, without conversation bodies.
export function headers(workspaceId: string, sourceIds?: readonly string[]) {
  let selection = workspaceRecords(workspaceId);
  if (sourceIds) selection = selection.where("source_id", "in", sourceIds);
  return query(
    selection
      .select([
        "source_id as sourceId",
        sql<number>`position::int`.as("position"),
        sql<number>`(record->>'turn')::int`.as("turn"),
        sql<RedactedRecord["kind"]>`record->>'kind'`.as("kind"),
        sql<string | null>`record->>'server'`.as("server"),
        sql<string | null>`record->>'tool'`.as("tool"),
        sql<"failed" | "completed" | null>`record->>'status'`.as("status"),
        sql<number | null>`(record->>'actionPosition')::int`.as("actionPosition"),
      ])
      .orderBy(sql`max(record->>'timestamp') over (partition by source_id) desc nulls last`)
      .orderBy("source_id")
      .orderBy("position"),
  );
}

export const load = Effect.fn(function* (workspaceId: string, items: readonly Located[]) {
  const result = new Map<string, RedactedRecord>();
  if (!items.length) return result;
  const rows = yield* query(
    workspaceRecords(workspaceId)
      .select(["source_id", "position", "record"])
      .where((eb) =>
        eb.or(
          items.map(({ sourceId, position }) =>
            eb.and({ source_id: sourceId, position: String(position) }),
          ),
        ),
      ),
  );
  for (const row of rows) {
    const record = yield* Schema.decodeUnknownEffect(RedactedRecord)(row.record);
    result.set(row.source_id + ".R" + row.position, record);
  }
  return result;
});

export function recordsIn(workspaceId: string, sourceId: string) {
  return db
    .selectFrom("workspace_sources")
    .innerJoin("source_records", "source_id", "workspace_sources.id")
    .select(identity)
    .select([
      sql<string>`position::text`.as("position"),
      "record",
      "importer_version as importerVersion",
      "redaction_version as redactionVersion",
    ])
    .where("workspace_id", "=", workspaceId)
    .where("workspace_sources.id", "=", sourceId);
}

export function decodeRecord(row: {
  id: string;
  position: string;
  record: unknown;
  importerVersion: string;
  redactionVersion: string;
}) {
  const { id, position, record, importerVersion, redactionVersion } = row;
  return Schema.decodeUnknownEffect(RedactedRecord)(record).pipe(
    Effect.map((value) => ({
      ...value,
      position: Number(position),
      ref: id + ".R" + position,
      importerVersion,
      redactionVersion,
    })),
  );
}
