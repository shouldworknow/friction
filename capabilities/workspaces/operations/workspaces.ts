import {
  requireDeveloper,
  requireInstallation,
  type DeveloperAuthorization,
  type InstallationAuthorization,
} from "@friction/access";
import { Effect, Match } from "effect";
import { SqlClient } from "effect/sql";
import {
  InvalidWorkspaceName,
  ProjectUnlinked,
  WorkspaceNameTaken,
  WorkspaceUnknown,
} from "../core/errors.ts";
import {
  associate,
  findWorkspace,
  insertWorkspace,
  linkedWorkspace,
  orderedWorkspaces,
  serializeProjectLinks,
} from "../persistence/workspaces.ts";

export type WorkspaceSelection =
  | { type: "project"; projectKey: string }
  | { type: "name"; name: string };

export const listWorkspaces = Effect.fn(function* (
  permission: InstallationAuthorization<"workspaces.list">,
) {
  yield* requireInstallation(permission, "workspaces.list");
  return yield* orderedWorkspaces();
});

const maxNameLength = 128;

export function workspaceName(input: string) {
  const name = input.trim();
  if (
    !name ||
    name.startsWith("-") ||
    Array.from(name).length > maxNameLength ||
    /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}\p{Cs}]/u.test(input)
  ) {
    return Effect.fail(new InvalidWorkspaceName({ maxLength: maxNameLength }));
  }
  return Effect.succeed(name);
}

export const createWorkspace = Effect.fn(function* (
  permission: InstallationAuthorization<"workspaces.create">,
  input: string,
) {
  yield* requireInstallation(permission, "workspaces.create");
  const name = yield* workspaceName(input);
  const [workspace] = yield* insertWorkspace(name);
  if (!workspace) return yield* Effect.fail(new WorkspaceNameTaken({ name }));
  return workspace;
});

// Resolve the target before asking for authority over a particular Workspace.
export const resolveWorkspace = Effect.fn(function* (
  permission: InstallationAuthorization<"workspaces.resolve">,
  selection: WorkspaceSelection,
) {
  yield* requireInstallation(permission, "workspaces.resolve");
  return yield* lookup(selection);
});

const lookupProject = Effect.fn(function* (projectKey: string) {
  const [workspace] = yield* linkedWorkspace(projectKey);
  if (!workspace) return yield* Effect.fail(new ProjectUnlinked());
  return workspace;
});

const lookupName = Effect.fn(function* (input: string) {
  const name = yield* workspaceName(input);
  const [workspace] = yield* findWorkspace("name", name);
  if (!workspace) return yield* Effect.fail(new WorkspaceUnknown({ name }));
  return workspace;
});

export const lookup = (selection: WorkspaceSelection) =>
  Match.value(selection).pipe(
    Match.discriminatorsExhaustive("type")({
      project: ({ projectKey }) => lookupProject(projectKey),
      name: ({ name }) => lookupName(name),
    }),
  );

export const initializeWorkspace = Effect.fn(function* (
  permission: InstallationAuthorization<"workspaces.initialize">,
  projectKey: string,
  defaultName: string,
) {
  yield* requireInstallation(permission, "workspaces.initialize");
  const client = yield* SqlClient.SqlClient;
  return yield* client.withTransaction(
    Effect.gen(function* () {
      yield* serializeProjectLinks;
      const [existing] = yield* linkedWorkspace(projectKey);
      if (existing) return existing;

      const name = yield* Effect.catch(workspaceName(defaultName), () =>
        Effect.succeed("workspace"),
      );
      let [workspace] = yield* insertWorkspace(name);
      for (let i = 2; !workspace; i++) {
        const suffix = `-${i}`;
        const stem = Array.from(name)
          .slice(0, maxNameLength - suffix.length)
          .join("");
        [workspace] = yield* insertWorkspace(stem + suffix);
      }
      yield* associate(projectKey, workspace.id);
      return workspace;
    }),
  );
});

export const linkWorkspace = Effect.fn(function* (
  permission: DeveloperAuthorization<"workspaces.link">,
  projectKey: string,
) {
  const id = yield* requireDeveloper(permission, "workspaces.link");
  const [workspace] = yield* findWorkspace("id", id);
  if (!workspace) throw new Error("Missing the authorized Workspace.");
  yield* associate(projectKey, workspace.id);
  return workspace;
});
