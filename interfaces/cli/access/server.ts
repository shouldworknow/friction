import type { Developer } from "@friction/access";
import { resolveWorkspace } from "@friction/workspaces";
import { Effect } from "effect";
import type { AccessRequest } from "./contract.ts";

export const manageAccess = Effect.fn(function* (
  request: typeof AccessRequest.Type,
  developer: Developer,
) {
  const workspace = yield* resolveWorkspace(
    developer.installation("workspaces.resolve"),
    request.selection,
  );
  if (request.action === "headers") {
    const bearer = yield* developer.bearer(
      developer.authorize("access.bearer", workspace.id),
      request.client,
    );
    return { headers: bearer ? { Authorization: bearer } : {} };
  }
  if (request.action === "revoke") {
    const changed = yield* developer.revoke(
      developer.authorize("access.revoke", workspace.id),
      request.client,
    );
    return { workspace, changed, grants: [] };
  }
  const changed =
    request.action === "grant" &&
    (yield* developer.grant(developer.authorize("access.grant", workspace.id), request.client));
  const grants = yield* developer.list(
    developer.authorize("access.list", workspace.id),
    request.action === "list" ? undefined : request.client,
  );
  return { workspace, changed, grants };
});
