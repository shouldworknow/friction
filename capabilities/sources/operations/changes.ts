import {
  inWorkspace,
  readingWorkspace,
  requireDeveloper,
  type DeveloperAuthorization,
} from "@friction/access";
import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { isDeepStrictEqual } from "node:util";
import { lockSelectedWorkspace } from "@friction/workspaces/locks";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";
import { StalePreview, UncheckedDisclosure } from "../core/errors.ts";
import type { SourceImport } from "../core/source.ts";
import { findSources } from "../persistence/history.ts";
import { compareSource, decodeSession, save } from "./history.ts";
import type { MatchesCredential } from "./disclosure.ts";

// Keep the redacted snapshot and grant IDs out of the preview's JSON representation.
const confirmation = Symbol("confirmation");

type ImportPermission = DeveloperAuthorization<"ingestion.importSession">;
const lockDestination = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  selection: WorkspaceSelection,
) {
  const destination = yield* lockSelectedWorkspace(workspaceId, selection);
  if (!destination) return yield* Effect.fail(new StalePreview());
  return destination;
});

/** Which of these sessions the Workspace holds already, and how many Records of each. */
export const importedSessions = Effect.fn(function* (
  permission: ImportPermission,
  sessions: readonly string[],
) {
  const workspaceId = yield* requireDeveloper(permission, "ingestion.importSession");
  if (!sessions.length) return [];
  return yield* readingWorkspace(workspaceId, findSources(workspaceId, sessions));
});

export const previewSource = Effect.fn(function* (
  permission: ImportPermission,
  selection: WorkspaceSelection,
  input: SourceImport,
  matches: MatchesCredential,
) {
  if (typeof matches !== "function") return yield* Effect.fail(new UncheckedDisclosure());
  const session = yield* decodeSession(input);
  const workspaceId = yield* requireDeveloper(permission, "ingestion.importSession");
  return yield* inWorkspace(
    workspaceId,
    Effect.gen(function* () {
      const { workspace, lockAccess } = yield* lockDestination(workspaceId, selection);
      const { change, disclosureRefs } = yield* compareSource(workspaceId, session, matches);
      const destination = yield* lockAccess;
      return {
        workspace,
        clients: destination.grants.map((grant) => grant.client),
        outcome: change.outcome,
        added: change.added,
        sourceId: change.outcome === "created" ? null : change.source.id,
        disclosureRefs,
        [confirmation]: { session, selection: { ...selection }, destination, change },
      } as const;
    }),
  );
});

export type SourcePreview = Effect.Success<ReturnType<typeof previewSource>>;

export const confirmSource = Effect.fn(function* (
  permission: ImportPermission,
  preview: SourcePreview,
) {
  const { session, selection, destination, change } = preview[confirmation];
  const workspaceId = yield* requireDeveloper(permission, "ingestion.importSession");
  return yield* inWorkspace(
    workspaceId,
    Effect.gen(function* () {
      const { lockAccess } = yield* lockDestination(workspaceId, selection);
      const current = yield* lockAccess;
      if (!isDeepStrictEqual(current, destination)) return yield* Effect.fail(new StalePreview());
      const { change: rechecked } = yield* compareSource(workspaceId, session);
      if (!isDeepStrictEqual(rechecked, change)) return yield* Effect.fail(new StalePreview());
      return yield* save(workspaceId, session, rechecked);
    }),
  );
});
