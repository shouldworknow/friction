import type { Developer } from "@friction/access";
import { findRecords } from "@friction/sources";
import { resolveWorkspace } from "@friction/workspaces";
import { Effect } from "effect";
import { SourceMissing } from "../sources/contract.ts";
import type { RecordsRequest } from "./contract.ts";

export const manageRecords = Effect.fn(function* (
  { selection, sourceId, offset, tool, status, search }: typeof RecordsRequest.Type,
  developer: Developer,
) {
  const { id: workspaceId, name: workspace } = yield* resolveWorkspace(
    developer.installation("workspaces.resolve"),
    selection,
  );
  const criteria = {
    ...(sourceId && { sourceIds: [sourceId] as const }),
    ...(tool && { tool }),
    ...(status && { status }),
    ...(search && { search }),
  };
  const page = yield* findRecords(
    developer.authorize("sources.read", workspaceId),
    criteria,
    offset,
  ).pipe(
    Effect.catchTag("SourcesUnavailable", () => Effect.fail(new SourceMissing({ workspace }))),
  );
  return { workspace, ...page };
});
