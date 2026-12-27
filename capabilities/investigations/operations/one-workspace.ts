import { type AuthorizedWorkspaceId, PermissionRefused } from "@friction/access/core";
import { Effect } from "effect";

/**
 * The Workspace that every permission of an operation is for. With permissions for different ones,
 * an operation could relate or keep in one Workspace what another one holds.
 */
export const oneWorkspace = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  ...others: AuthorizedWorkspaceId[]
) {
  if (others.some((other) => other !== workspaceId))
    return yield* Effect.fail(new PermissionRefused());
  return workspaceId;
});
