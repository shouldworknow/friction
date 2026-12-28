import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { Effect, Schema } from "effect";
import { sql } from "kysely";
import { db, query } from "./query.ts";
import {
  type Citation,
  recordRef,
  RedactedRecord,
  type SourceId,
  TimelineRecord,
} from "../core/source.ts";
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

const decode = <Saved>(schema: Schema.ConstraintDecoder<Saved>, record: unknown) =>
  Schema.decodeUnknownEffect(schema)(record).pipe(Effect.mapError(() => new UnreadableRecord()));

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
    const record = yield* decode(RedactedRecord, row.record);
    result.set(recordRef(row.source_id, row.position), record);
  }
  return result;
});

type Range = { readonly from: number; readonly to: number; readonly limit?: number };

function within(records: ReturnType<typeof workspaceRecords>, { from, to, limit }: Range) {
  const inRange = records.where("position", ">=", String(from)).where("position", "<=", String(to));
  return limit === undefined ? inRange : inRange.limit(limit);
}

/** Reads what a Source holds in a range or at some positions, in order. */
export const savedRecords = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  id: SourceId,
  wanted: Range | readonly number[],
) {
  const records = workspaceRecords(workspaceId).where("source_id", "=", id);
  const chosen =
    "from" in wanted
      ? within(records, wanted)
      : records.where("position", "in", wanted.map(String));
  const rows = yield* query(
    chosen
      .select(["position", "record", "importer_version", "redaction_version"])
      .orderBy("position"),
  );

  return yield* Effect.forEach(rows, (row) =>
    Effect.map(decode(RedactedRecord, row.record), (record) => ({
      ref: recordRef(id, row.position),
      position: Number(row.position),
      importerVersion: row.importer_version,
      redactionVersion: row.redaction_version,
      record,
    })),
  );
});

// Payloads make up most of a Source, so read only those that a TimelineRecord keeps.
const timelineRecord = sql`case when record->>'status' = 'failed'
 then record else record - 'payloadJson' end`.as("record");

/** The whole session in order, as a timeline needs it. */
export const timelineRecords = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  id: SourceId,
) {
  const rows = yield* query(
    workspaceRecords(workspaceId)
      .select(timelineRecord)
      .where("source_id", "=", id)
      .orderBy("position"),
  );
  return yield* Effect.forEach(rows, ({ record }) => decode(TimelineRecord, record));
});
