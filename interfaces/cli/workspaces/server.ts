import type { DeveloperPermissions } from "@friction/access";
import {
  type WorkspaceSelection,
  createWorkspace,
  initializeWorkspace,
  linkWorkspace,
  listWorkspaces,
  resolveWorkspace,
} from "@friction/workspaces";
import { Effect } from "effect";
import type { Operation } from "./contract.ts";

export function manageWorkspaces(input: Operation, developer: DeveloperPermissions) {
  const resolve = (selection: WorkspaceSelection) =>
    resolveWorkspace(developer.installation("workspaces.resolve"), selection);
  switch (input.action) {
    case "list":
      return listWorkspaces(developer.installation("workspaces.list"));
    case "create":
      return Effect.map(
        createWorkspace(developer.installation("workspaces.create"), input.name),
        (row) => [row],
      );
    case "initialize":
      return Effect.map(
        initializeWorkspace(
          developer.installation("workspaces.initialize"),
          input.projectKey,
          input.name,
        ),
        (row) => [row],
      );
    case "link":
      return resolve({ name: input.name }).pipe(
        Effect.flatMap(({ id }) =>
          linkWorkspace(developer.authorize("workspaces.link", id), input.projectKey),
        ),
        Effect.map((row) => [row]),
      );
    case "resolve":
      return Effect.map(resolve({ projectKey: input.projectKey }), (row) => [row]);
    case "select":
      return Effect.map(resolve({ name: input.name }), (row) => [row]);
    default:
      throw new Error("Unknown Workspace operation.");
  }
}
