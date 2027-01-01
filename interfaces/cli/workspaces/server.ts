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
  const resolve = (selection: WorkspaceSelection) => resolveWorkspace(developer, selection);

  return {
    list: () => listWorkspaces(developer),
    create: ({ name }) => createWorkspace(developer, name),
    initialize: ({ projectKey, name }) => initializeWorkspace(developer, projectKey, name),
    link: ({ projectKey, name }) =>
      Effect.flatMap(resolve({ type: "name", name }), ({ id }) =>
        linkWorkspace(developer.in(id), projectKey),
      ),
    resolve: ({ projectKey }) => resolve({ type: "project", projectKey }),
    select: ({ name }) => resolve({ type: "name", name }),
  };
});
