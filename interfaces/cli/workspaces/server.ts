import type { DeveloperPermissions } from "@friction/access";
import {
  type WorkspaceSelection,
  createWorkspace,
  initializeWorkspace,
  linkWorkspace,
  listWorkspaces,
  resolveWorkspace,
} from "@friction/workspaces";
import { Effect, Match } from "effect";
import type { WorkspacesRequest } from "./contract.ts";

export function manageWorkspaces(request: WorkspacesRequest, developer: DeveloperPermissions) {
  const resolve = (selection: WorkspaceSelection) =>
    resolveWorkspace(developer.installation("workspaces.resolve"), selection);

  return Match.value(request).pipe(
    Match.discriminatorsExhaustive("action")({
      list: () => listWorkspaces(developer.installation("workspaces.list")),
      create: ({ name }) => createWorkspace(developer.installation("workspaces.create"), name),
      initialize: ({ projectKey, name }) =>
        initializeWorkspace(developer.installation("workspaces.initialize"), projectKey, name),
      link: ({ projectKey, name }) =>
        Effect.flatMap(resolve({ type: "name", name }), ({ id }) =>
          linkWorkspace(developer.authorize("workspaces.link", id), projectKey),
        ),
      resolve: ({ projectKey }) => resolve({ type: "project", projectKey }),
      select: ({ name }) => resolve({ type: "name", name }),
    }),
  );
}
