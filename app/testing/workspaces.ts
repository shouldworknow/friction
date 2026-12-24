import { developer } from "@friction/access/testing";
import * as workspaces from "@friction/workspaces";
import { Effect } from "effect";

export function createWorkspace(name: string) {
  return workspaces.createWorkspace(developer.installation("workspaces.create"), name);
}

export function initializeWorkspace(projectKey: string, name: string) {
  return workspaces.initializeWorkspace(
    developer.installation("workspaces.initialize"),
    projectKey,
    name,
  );
}

export function listWorkspaces() {
  return workspaces.listWorkspaces(developer.installation("workspaces.list"));
}

export function resolveWorkspace(selection: workspaces.WorkspaceSelection) {
  return workspaces.resolveWorkspace(developer.installation("workspaces.resolve"), selection);
}

export const linkWorkspace = Effect.fn(function* (projectKey: string, name: string) {
  const { id } = yield* resolveWorkspace({ type: "name", name });
  return yield* workspaces.linkWorkspace(developer.authorize("workspaces.link", id), projectKey);
});
