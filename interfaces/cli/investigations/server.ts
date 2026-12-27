import type { Developer } from "@friction/access";
import {
  deleteInvestigation,
  listInvestigations,
  readInvestigation,
} from "@friction/investigations";
import { sourceCatalog } from "@friction/sources";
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
    if (investigation) {
      const catalog = yield* sourceCatalog(developer.authorize("sources.list", workspaceId));
      const present = new Set(catalog.map((source) => source.id));
      const examined = investigation.sources.map((source) => source.id);
      return { workspace, investigation, removed: examined.filter((one) => !present.has(one)) };
    }
  } else {
    const permission = developer.authorize("investigations.delete", workspaceId);
    if (yield* deleteInvestigation(permission, id)) return { deleted: id };
  }
  return yield* Effect.fail(new InvestigationMissing({ workspace }));
});
