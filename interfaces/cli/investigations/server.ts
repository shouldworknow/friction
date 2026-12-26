import type { Developer } from "@friction/access";
import {
  deleteInvestigation,
  listInvestigations,
  readInvestigation,
} from "@friction/investigations";
import { resolveWorkspace } from "@friction/workspaces";
import { Effect } from "effect";
import { InvestigationMissing, type InvestigationsRequest } from "./contract.ts";

export const manageInvestigations = Effect.fn(function* (
  request: typeof InvestigationsRequest.Type,
  developer: Developer,
) {
  const { id: workspaceId, name: workspace } = yield* resolveWorkspace(
    developer.installation("workspaces.resolve"),
    request.selection,
  );
  if (request.action === "list") {
    const permission = developer.authorize("investigations.list", workspaceId);
    return { workspace, investigations: yield* listInvestigations(permission) };
  }

  const { id } = request;
  if (request.action === "show") {
    const permission = developer.authorize("investigations.read", workspaceId);
    const investigation = yield* readInvestigation(permission, id);
    if (investigation) return { workspace, investigation };
  } else {
    const permission = developer.authorize("investigations.delete", workspaceId);
    if (yield* deleteInvestigation(permission, id)) return { deleted: id };
  }
  return yield* Effect.fail(new InvestigationMissing({ workspace }));
});
