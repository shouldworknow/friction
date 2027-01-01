import type { Developer } from "@friction/access";
import { developer, identifiedRequest } from "@friction/access/testing";
import * as workspaces from "@friction/workspaces";
import { Effect } from "effect";

export function createWorkspace(name: string) {
  return workspaces.createWorkspace(developer, name);
}

export function initializeWorkspace(projectKey: string, name: string) {
  return workspaces.initializeWorkspace(developer, projectKey, name);
}

export function listWorkspaces() {
  return workspaces.listWorkspaces(developer);
}

export function resolveWorkspace(selection: workspaces.WorkspaceSelection) {
  return workspaces.resolveWorkspace(developer, selection);
}

export const linkWorkspace = Effect.fn(function* (projectKey: string, name: string) {
  const { id } = yield* resolveWorkspace({ type: "name", name });
  return yield* workspaces.linkWorkspace(developer.in(id), projectKey);
});

/** Runs an operation whose request ends once it was let in to look up this Workspace, not before. */
export function endingAtLookup<A, E, R>(
  workspace: string,
  operation: (
    developer: Developer,
    selection: workspaces.WorkspaceSelection,
  ) => Effect.Effect<A, E, R>,
) {
  const request = identifiedRequest();
  const selection = {
    type: "name",
    get name() {
      request.close();
      return workspace;
    },
  } as const;
  return request.provide(operation(request.developer, selection));
}
