import {
  requireDeveloper,
  type DeveloperAuthorization,
  type InstallationAuthorization,
} from "@friction/access";
import { PermissionRefused } from "@friction/access/core";
import { resolveWorkspace, type WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";

export type ImportPermission = DeveloperAuthorization<"ingestion.importSession">;
export type AuthorizeImport = (workspaceId: string) => ImportPermission;

/** The developer's permission to import into a Workspace. */
export const authorizeWorkspace = Effect.fn(function* (
  authorize: AuthorizeImport,
  workspaceId: string,
) {
  const permission = authorize(workspaceId);
  if ((yield* requireDeveloper(permission, "ingestion.importSession")) !== workspaceId)
    return yield* Effect.fail(new PermissionRefused());
  return permission;
});

/** The Workspace that a developer selected, and their permission to import into it. */
export const authorizeSelection = Effect.fn(function* (
  resolution: InstallationAuthorization<"workspaces.resolve">,
  authorize: AuthorizeImport,
  selection: WorkspaceSelection,
) {
  const workspace = yield* resolveWorkspace(resolution, selection);
  const permission = yield* authorizeWorkspace(authorize, workspace.id);
  return { workspace: workspace.name, permission };
});
