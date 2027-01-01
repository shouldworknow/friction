import { type Developer, requireWorkspaceDeveloper } from "@friction/access";
import { resolveWorkspace, type WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";

/** The developer at work in a Workspace, once it's clear that they may import into it. */
export const importerIn = Effect.fn(function* (developer: Developer, workspaceId: string) {
  const importer = developer.in(workspaceId);
  yield* requireWorkspaceDeveloper(importer, "ingestion.importSession");
  return importer;
});

/** The Workspace that a developer selected, and the developer at work in it. */
export const importerForSelection = Effect.fn(function* (
  developer: Developer,
  selection: WorkspaceSelection,
) {
  const workspace = yield* resolveWorkspace(developer, selection);
  return { workspace: workspace.name, importer: yield* importerIn(developer, workspace.id) };
});
