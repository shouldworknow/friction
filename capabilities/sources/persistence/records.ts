import { Effect, Schema } from "effect";
import { sql } from "kysely";
import { identity } from "./catalog.ts";
import { db } from "./query.ts";
import { RedactedRecord } from "../core/source.ts";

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
