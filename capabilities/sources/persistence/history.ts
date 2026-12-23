import { Effect } from "effect";
import { sql } from "kysely";
import type { RedactedRecord, SourceImport } from "../core/source.ts";
import { db, query } from "./query.ts";
import { summaries } from "./catalog.ts";

export function findSource(workspaceId: string, session: SourceImport) {
  return query(
    summaries(workspaceId)
      .where("type", "=", session.type)
      .where("external_id", "=", session.externalId.toLowerCase()),
  );
}

export function savedRecords(id: string, start: number, end: number) {
  return query(
    db
      .selectFrom("source_records")
      .select(["position", "record"])
      .where("source_id", "=", id)
      .where("position", ">=", String(start))
      .where("position", "<=", String(end))
      .orderBy("position"),
  );
}

export function createSource(workspaceId: string, id: string, type: string, externalId: string) {
  return query(
    db
      .insertInto("workspace_sources")
      .values({ id, workspace_id: workspaceId, type, external_id: externalId }),
  );
}

export function deleteSource(workspaceId: string, id: string) {
  return query(
    db
      .deleteFrom("workspace_sources")
      .where("workspace_id", "=", workspaceId)
      .where("id", "=", id)
      .returning(["workspace_id as workspaceId", "type", "external_id as externalId"]),
  );
}

// Bound both the number of bind parameters and the JSON assembled per query.
// One large Record gets its own batch.
function* batches(records: readonly RedactedRecord[], start: number, end: number) {
  let encoded: string[] = [];
  let bytes = 0;
  for (const [index, record] of records.slice(start, end).entries()) {
    const value = JSON.stringify(record);
    const length = Buffer.byteLength(value);
    if (encoded.length && (encoded.length === 256 || bytes + length > 2 * 1024 * 1024)) {
      yield { offset: start + index - encoded.length, encoded };
      bytes = 0;
      encoded = [];
    }
    encoded.push(value);
    bytes += length;
  }
  if (encoded.length) yield { offset: end - encoded.length, encoded };
}

// A PostgreSQL DataRow must fit the 16 MiB Effect driver limit. Measure
// PostgreSQL's rendered JSONB and reserve room for identity and framing.
const readable = sql<boolean>`octet_length(record::text) + octet_length(importer_version)
 + octet_length(redaction_version) <= ${16 * 1024 * 1024 - 1024}`.as("readable");

export const append = Effect.fn(function* (id: string, session: SourceImport, start: number) {
  for (const { offset, encoded } of batches(session.records, start, session.records.length)) {
    const inserted = yield* query(
      db
        .insertInto("source_records")
        .values(
          encoded.map((record, i) => ({
            source_id: id,
            position: offset + i + 1,
            record,
            importer_version: session.importerVersion,
            redaction_version: session.redactionVersion,
          })),
        )
        .returning(readable),
    );
    if (inserted.some((row) => !row.readable))
      return yield* Effect.fail("A Record is too large to read back safely.");
  }
  return undefined;
});
