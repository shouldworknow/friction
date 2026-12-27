import { createWorkspace, listWorkspaces } from "@friction/workspaces";
import { Effect } from "effect";
import type { Runners } from "./operations.ts";

export function workspaceData({ read, answer }: Runners) {
  return {
    workspaces: () =>
      read("workspaces", (developer) =>
        Effect.map(listWorkspaces(developer.installation("workspaces.list")), (all) => [...all]),
      ),
    createWorkspace: (name: string) =>
      answer("createWorkspace", (developer) =>
        createWorkspace(developer.installation("workspaces.create"), name),
      ),
  };
}
