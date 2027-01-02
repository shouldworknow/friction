import { inWorkspace, withoutPermission } from "@friction/access/testing";
import { Effect } from "effect";
import { parseRecordRef, type SourceId } from "./core/source.ts";
import { query } from "./persistence/query.ts";
import { summaries } from "./persistence/catalog.ts";
import { savedRecords } from "./persistence/records.ts";

export { Advice, WorkspaceRead } from "./ai/workspace-read.ts";
export { previewSource, confirmSource } from "./operations/changes.ts";

export function listSources(workspaceId: string) {
  const id = withoutPermission(workspaceId);
  return inWorkspace(id, query(summaries(id).orderBy("id")));
}

type SavedRecord = Effect.Success<ReturnType<typeof savedRecords>>[number];
const flatten = ({ record, ...saved }: SavedRecord) => ({ ...record, ...saved });

// These look up what was saved. Test reading itself through `readRecords` or `readSourcePage`.
export const readSource = Effect.fn(function* (workspace: string, id: SourceId) {
  const workspaceId = withoutPermission(workspace);
  return yield* inWorkspace(
    workspaceId,
    Effect.gen(function* () {
      const [source] = yield* query(summaries(workspaceId).where("id", "=", id));
      if (!source) return undefined;
      const range = { from: 1, to: source.recordCount };
      const records = yield* savedRecords(workspaceId, id, range);
      return { ...source, records: records.map(flatten) };
    }),
  );
});

export const readRecord = Effect.fn(function* (workspace: string, ref: string) {
  const workspaceId = withoutPermission(workspace);
  const target = parseRecordRef(ref);
  if (!target) return undefined;
  const { id, position } = target;
  const [saved] = yield* inWorkspace(
    workspaceId,
    savedRecords(workspaceId, id, { from: position, to: position }),
  );
  return saved && { sourceId: id, ...flatten(saved) };
});
