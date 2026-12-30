import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { Effect } from "effect";
import { sql } from "kysely";
import { RecordTooLarge } from "../core/errors.ts";
import type { RedactedRecord, SourceId, SourceImport } from "../core/source.ts";
import { db, query } from "./query.ts";
import { summaries } from "./catalog.ts";

export const findSource = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  session: SourceImport,
) {
  const [source] = yield* query(
    summaries(workspaceId)
      .where("type", "=", session.type)
      .where("external_id", "=", session.externalId.toLowerCase()),
  );
  return source;
});

/** The Sources that hold any of these sessions, by the agent's own session ID. */
export function findSources(workspaceId: AuthorizedWorkspaceId, sessions: readonly string[]) {
  return query(summaries(workspaceId).where("external_id", "in", sessions));
}

export const countRecords = Effect.fn(function* (workspaceId: AuthorizedWorkspaceId, id: SourceId) {
  const [source] = yield* query(summaries(workspaceId).where("id", "=", id));
  return source?.recordCount;
});

export function createSource(
  workspaceId: AuthorizedWorkspaceId,
  { id, type, externalId }: { id: SourceId; type: SourceImport["type"]; externalId: string },
) {
  return query(
    db
      .insertInto("workspace_sources")
      .values({ id, workspace_id: workspaceId, type, external_id: externalId }),
  );
}

export const deleteSource = Effect.fn(function* (workspaceId: AuthorizedWorkspaceId, id: SourceId) {
  const [deleted] = yield* query(
    db
      .deleteFrom("workspace_sources")
      .where("workspace_id", "=", workspaceId)
      .where("id", "=", id)
      .returning(["workspace_id as workspaceId", "type", "external_id as externalId"]),
  );
  return deleted;
});

type EncodedRecord = { position: number; record: string };

// Bound both the number of bind parameters and the JSON assembled per query.
// One large Record gets its own batch.
function* batches(records: readonly RedactedRecord[], start: number) {
  let batch: EncodedRecord[] = [];
  let batchBytes = 0;
  for (const [index, value] of records.slice(start).entries()) {
    const record = JSON.stringify(value);
    const bytes = Buffer.byteLength(record);
    const full = batch.length === 256 || batchBytes + bytes > 2 * 1024 * 1024;
    if (batch.length && full) {
      yield batch;
      batch = [];
      batchBytes = 0;
    }
    batch.push({ position: start + index + 1, record });
    batchBytes += bytes;
  }
  if (batch.length) yield batch;
}

// A PostgreSQL DataRow must fit the 16 MiB Effect driver limit. Measure
// PostgreSQL's rendered JSONB and reserve room for identity and framing.
const readable = sql<boolean>`octet_length(record::text) + octet_length(importer_version)
 + octet_length(redaction_version) <= ${16 * 1024 * 1024 - 1024}`.as("readable");

export const append = Effect.fn(function* (id: SourceId, session: SourceImport, start: number) {
  for (const batch of batches(session.records, start)) {
    const inserted = yield* query(
      db
        .insertInto("source_records")
        .values(
          batch.map(({ position, record }) => ({
            source_id: id,
            position,
            record,
            importer_version: session.importerVersion,
            redaction_version: session.redactionVersion,
            imported_at: sql<Date>`now()`,
          })),
        )
        .returning(readable),
    );
    if (inserted.some((row) => !row.readable)) return yield* Effect.fail(new RecordTooLarge());
  }
  return undefined;
});
