import { lockWorkspace } from "@friction/workspaces/locks";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import type { SourceImport } from "./core/source.ts";
import { decodeSession, compareSource, save } from "./operations/history.ts";
import { query } from "./persistence/query.ts";
import { summaries } from "./persistence/catalog.ts";
import { recordsIn, decodeRecord } from "./persistence/records.ts";

export { previewSource, confirmSource } from "./operations/changes.ts";

export function listSources(workspaceId: string) {
  return query(summaries(workspaceId).orderBy("id"));
}

export const importSource = Effect.fn(function* (workspaceId: string, input: SourceImport) {
  const session = yield* decodeSession(input);
  const client = yield* SqlClient.SqlClient;
  return yield* client.withTransaction(
    Effect.gen(function* () {
      // A first import has no Source row to lock. Serialize writers within the Workspace.
      yield* lockWorkspace(workspaceId);
      const { change } = yield* compareSource(workspaceId, session);
      return yield* save(workspaceId, session, change);
    }),
  );
});

export const readSource = Effect.fn(function* (workspaceId: string, id: string) {
  const rows = yield* query(recordsIn(workspaceId, id).orderBy("source_records.position"));
  const first = rows[0];
  if (!first) return undefined;
  const records = yield* Effect.forEach(rows, decodeRecord);
  return { id, type: first.type, externalId: first.externalId, recordCount: rows.length, records };
});

export const readRecord = Effect.fn(function* (workspaceId: string, ref: string) {
  const [, id, position] = /^(src_[a-f0-9-]+)\.R([1-9]\d*)$/.exec(ref) ?? [];
  if (!id || !position || !Number.isSafeInteger(Number(position))) return undefined;
  const [row] = yield* query(recordsIn(workspaceId, id).where("position", "=", position));
  if (!row) return undefined;
  return { sourceId: id, ...(yield* decodeRecord(row)) };
});
