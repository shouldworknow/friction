import { withoutPermission } from "@friction/access/testing";
import { lockWorkspace } from "@friction/workspaces/locks";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { parseRecordRef, type SourceId, type SourceImport } from "./core/source.ts";
import { decodeSession, compareSource, save } from "./operations/history.ts";
import { query } from "./persistence/query.ts";
import { summaries } from "./persistence/catalog.ts";
import { recordsIn, decodeRecord } from "./persistence/records.ts";

export { previewSource, confirmSource } from "./operations/changes.ts";

export function listSources(workspaceId: string) {
  return query(summaries(withoutPermission(workspaceId)).orderBy("id"));
}

export const importSource = Effect.fn(function* (id: string, input: SourceImport) {
  const workspaceId = withoutPermission(id);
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

export const readSource = Effect.fn(function* (workspaceId: string, id: SourceId) {
  const rows = yield* query(
    recordsIn(withoutPermission(workspaceId), id).orderBy("source_records.position"),
  );
  const first = rows[0];
  if (!first) return undefined;
  const records = yield* Effect.forEach(rows, decodeRecord);
  return { id, type: first.type, externalId: first.externalId, recordCount: rows.length, records };
});

export const readRecord = Effect.fn(function* (workspaceId: string, ref: string) {
  const target = parseRecordRef(ref);
  if (!target) return undefined;
  const { id, position } = target;
  const [row] = yield* query(
    recordsIn(withoutPermission(workspaceId), id).where("position", "=", String(position)),
  );
  if (!row) return undefined;
  return { sourceId: id, ...(yield* decodeRecord(row)) };
});
