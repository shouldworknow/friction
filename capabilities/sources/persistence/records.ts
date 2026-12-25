import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { Effect, Schema } from "effect";
import { sql } from "kysely";
import { identity } from "./catalog.ts";
import { db, query } from "./query.ts";
import { type Citation, recordRef, RedactedRecord, type SourceId } from "../core/source.ts";
import { UnreadableRecord } from "../core/errors.ts";
import type { Context } from "../core/read-request.ts";
import type { Located } from "../core/records.ts";

function workspaceRecords(workspaceId: AuthorizedWorkspaceId) {
  return db
    .selectFrom("workspace_sources")
    .innerJoin("source_records", "source_id", "workspace_sources.id")
    .where("workspace_id", "=", workspaceId);
}

// A citation needs its counterpart even without context, for status and
// counterpartRef. Feedback points back directly. For an Action, walk forward
// in Source order only until its linked Feedback, skipping concurrent calls.
function citedPositions(workspaceId: AuthorizedWorkspaceId, citations: readonly Citation[]) {
  return workspaceRecords(workspaceId)
    .where((eb) =>
      eb.or(
        citations.map(({ id, position }) => eb.and({ source_id: id, position: String(position) })),
      ),
    )
    .select([
      "source_id",
      sql<string>`unnest(array[position, case when record->>'kind' = 'action' then (
        select f.position from source_records as f
        where f.source_id = source_records.source_id and f.position > source_records.position
          and f.record->>'actionPosition' = source_records.position::text
        order by f.position limit 1
      ) else (record->>'actionPosition')::bigint end])`.as("position"),
    ]);
}

export function browsedHeaders(
  workspaceId: AuthorizedWorkspaceId,
  sourceIds?: readonly SourceId[],
) {
  const records = workspaceRecords(workspaceId);
  if (sourceIds) return headers(records.where("source_id", "in", sourceIds));

  const latestActivity = sql`max(record->>'timestamp') over (partition by source_id)`;
  return headers(records.orderBy(sql`${latestActivity} desc nulls last`));
}

export function citedHeaders(
  workspaceId: AuthorizedWorkspaceId,
  citations: readonly Citation[],
  context: Context,
) {
  const records = workspaceRecords(workspaceId);
  if (context === "turn") {
    const sourceIds = citations.map(({ id }) => id);
    return headers(records.where("source_id", "in", sourceIds));
  }
  const positions = citedPositions(workspaceId, citations);
  return headers(records.where(sql<boolean>`(source_id, position) in (${positions})`));
}

function headers(records: ReturnType<typeof workspaceRecords>) {
  return query(
    records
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
      .orderBy("source_id")
      .orderBy("position"),
  );
}

const decode = (record: unknown) =>
  Schema.decodeUnknownEffect(RedactedRecord)(record).pipe(
    Effect.mapError(() => new UnreadableRecord()),
  );

export const load = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  items: readonly Located[],
) {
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
    const record = yield* decode(row.record);
    result.set(recordRef(row.source_id, row.position), record);
  }
  return result;
});

export function recordsIn(workspaceId: AuthorizedWorkspaceId, sourceId: SourceId) {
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
  id: SourceId;
  position: string;
  record: unknown;
  importerVersion: string;
  redactionVersion: string;
}) {
  const { id, position, record, importerVersion, redactionVersion } = row;
  return decode(record).pipe(
    Effect.map((value) => ({
      ...value,
      position: Number(position),
      ref: recordRef(id, position),
      importerVersion,
      redactionVersion,
    })),
  );
}
