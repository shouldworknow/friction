import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { lockGrants } from "@friction/access/locks";
import { Effect, Match } from "effect";
import { lockProjectLink, lockWorkspaceRow } from "../persistence/workspaces.ts";
import { lookup, workspaceName, type WorkspaceSelection } from "./workspaces.ts";

// The caller owns the transaction.
const lockWorkspace = Effect.fn(function* (workspaceId: AuthorizedWorkspaceId, name?: string) {
  const [workspace] = yield* lockWorkspaceRow(workspaceId, name);
  return workspace !== undefined;
});

// A project may have been relinked since resolution.
const lockLinkedWorkspace = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  projectKey: string,
) {
  const [linked] = yield* lockProjectLink(projectKey);
  if (linked?.workspace_id !== workspaceId) return false;
  return yield* lockWorkspace(workspaceId);
});

export const lockSelection = (workspaceId: AuthorizedWorkspaceId, selection: WorkspaceSelection) =>
  Match.value(selection).pipe(
    Match.discriminatorsExhaustive("type")({
      project: ({ projectKey }) => lockLinkedWorkspace(workspaceId, projectKey),
      name: ({ name }) =>
        Effect.flatMap(workspaceName(name), (valid) => lockWorkspace(workspaceId, valid)),
    }),
  );

export const lockSelectedWorkspace = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  selection: WorkspaceSelection,
) {
  const workspace = yield* lookup(selection);
  // FOR UPDATE blocks new grants. Defer locking existing grants so revocations
  // can still complete while the caller inspects the Workspace.
  if (workspace.id !== workspaceId || !(yield* lockSelection(workspaceId, selection)))
    return undefined;
  return {
    workspace,
    lockAccess: Effect.map(lockGrants(workspaceId), (grants) => ({ workspace, grants })),
  };
});
