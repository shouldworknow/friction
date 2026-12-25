import { inWorkspace, withoutPermission } from "@friction/access/testing";
import { Effect } from "effect";
import { parseRecordRef, type SourceId } from "./core/source.ts";
import { query } from "./persistence/query.ts";
import { summaries } from "./persistence/catalog.ts";
import { recordsIn, decodeRecord } from "./persistence/records.ts";

export { previewSource, confirmSource } from "./operations/changes.ts";

export function listSources(workspaceId: string) {
  const id = withoutPermission(workspaceId);
  return inWorkspace(id, query(summaries(id).orderBy("id")));
}

// These look up what was saved. Test reading itself through `readRecords` or `readSourcePage`.
export const readSource = Effect.fn(function* (workspace: string, id: SourceId) {
  const workspaceId = withoutPermission(workspace);
  const rows = yield* inWorkspace(
    workspaceId,
    query(recordsIn(workspaceId, id).orderBy("source_records.position")),
  );
  const first = rows[0];
  if (!first) return undefined;
  const records = yield* Effect.forEach(rows, decodeRecord);
  return { id, type: first.type, externalId: first.externalId, recordCount: rows.length, records };
});

export const readRecord = Effect.fn(function* (workspace: string, ref: string) {
  const workspaceId = withoutPermission(workspace);
  const target = parseRecordRef(ref);
  if (!target) return undefined;
  const { id, position } = target;
  const [row] = yield* inWorkspace(
    workspaceId,
    query(recordsIn(workspaceId, id).where("position", "=", String(position))),
  );
  if (!row) return undefined;
  return { sourceId: id, ...(yield* decodeRecord(row)) };
});
