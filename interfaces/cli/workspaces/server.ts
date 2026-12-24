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

export const manageWorkspaces = Effect.fn(function* (
  input: Operation,
  developer: DeveloperPermissions,
) {
  const resolve = (selection: WorkspaceSelection) =>
    resolveWorkspace(developer.installation("workspaces.resolve"), selection);
  switch (input.action) {
    case "list":
      return yield* listWorkspaces(developer.installation("workspaces.list"));
    case "create":
      return yield* createWorkspace(developer.installation("workspaces.create"), input.name);
    case "initialize":
      return yield* initializeWorkspace(
        developer.installation("workspaces.initialize"),
        input.projectKey,
        input.name,
      );
    case "link": {
      const { id } = yield* resolve({ type: "name", name: input.name });
      return yield* linkWorkspace(developer.authorize("workspaces.link", id), input.projectKey);
    }
    case "resolve":
      return yield* resolve({ type: "project", projectKey: input.projectKey });
    case "select":
      return yield* resolve({ type: "name", name: input.name });
    default:
      throw new Error("Unknown Workspace operation.");
  }
});
