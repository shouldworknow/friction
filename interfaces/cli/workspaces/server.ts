import {
  type WorkspaceSelection,
  createWorkspace,
  initializeWorkspace,
  linkWorkspace,
  listWorkspaces,
  resolveWorkspace,
} from "@friction/workspaces";
import { Effect } from "effect";
import { route } from "../routes.ts";
import { workspacesContract } from "./contract.ts";

export const workspacesRoute = route(workspacesContract, (developer) => {
  const resolve = (selection: WorkspaceSelection) =>
    resolveWorkspace(developer.installation("workspaces.resolve"), selection);

  return {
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
  };
});
