import { lockGrants } from "@friction/access/locks";
import { Effect } from "effect";
import { lockProjectLink, lockWorkspaceRow } from "../persistence/workspaces.ts";
import { lookup, workspaceName, type WorkspaceSelection } from "./workspaces.ts";

// The caller owns the transaction. A project may have been relinked since resolution.
export const lockWorkspace = Effect.fn(function* (
  workspaceId: string,
  selection?: WorkspaceSelection,
) {
  if (selection && "projectKey" in selection) {
    const [linked] = yield* lockProjectLink(selection.projectKey);
    if (linked?.workspace_id !== workspaceId) return false;
  }
  const name = selection && "name" in selection ? yield* workspaceName(selection.name) : undefined;
  const [workspace] = yield* lockWorkspaceRow(workspaceId, name);
  return workspace !== undefined;
});

export const lockSelectedWorkspace = Effect.fn(function* (
  workspaceId: string,
  selection: WorkspaceSelection,
) {
  const workspace = yield* lookup(selection);
  // FOR UPDATE blocks new grants. Defer locking existing grants so revocations
  // can still complete while the caller inspects the Workspace.
  if (workspace.id !== workspaceId || !(yield* lockWorkspace(workspaceId, selection)))
    return undefined;
  return {
    workspace,
    lockAccess: Effect.map(lockGrants(workspace.id), (grants) => ({ workspace, grants })),
  };
});
