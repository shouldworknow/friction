import type { Developer } from "@friction/access";
import {
  deleteInvestigation,
  listInvestigations,
  readInvestigation,
} from "@friction/investigations";
import type { Investigation } from "@friction/investigations/core";
import { sourceCatalog } from "@friction/sources";
import { resolveWorkspace } from "@friction/workspaces";
import { Effect } from "effect";
import { InvestigationMissing, type InvestigationsRequest } from "./contract.ts";

/** The Sources an Investigation examined that are gone by now. */
export const removedSince = Effect.fn(function* (
  { sources }: Investigation,
  developer: Developer,
  workspaceId: string,
) {
  const catalog = yield* sourceCatalog(developer.authorize("sources.list", workspaceId));
  const present = new Set(catalog.map((source) => source.id));
  return sources.map((source) => source.id).filter((id) => !present.has(id));
});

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
      const removed = yield* removedSince(investigation, developer, workspaceId);
      return { workspace, investigation, removed };
    }
  } else {
    const permission = developer.authorize("investigations.delete", workspaceId);
    if (yield* deleteInvestigation(permission, id)) return { deleted: id };
  }
  return yield* Effect.fail(new InvestigationMissing({ workspace }));
});
