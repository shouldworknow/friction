import { requireDeveloper, type DeveloperAuthorization } from "@friction/access";
import { isDeepStrictEqual } from "node:util";
import { lockSelectedWorkspace } from "@friction/workspaces/locks";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { StalePreview, UncheckedDisclosure } from "../core/errors.ts";
import type { SourceImport } from "../core/source.ts";
import { compareSource, decodeSession, save } from "./history.ts";
import type { MatchesCredential } from "./disclosure.ts";

// Keep the redacted snapshot and grant IDs out of the preview's JSON representation.
const confirmation = Symbol("confirmation");

type ImportPermission = DeveloperAuthorization<"ingestion.importCodex">;
const lockDestination = Effect.fn(function* (
  permission: ImportPermission,
  selection: WorkspaceSelection,
) {
  const workspaceId = yield* requireDeveloper(permission, "ingestion.importCodex");
  const destination = yield* lockSelectedWorkspace(workspaceId, selection);
  if (!destination) return yield* Effect.fail(new StalePreview());
  // The lock confirmed that this is the selected Workspace's own ID.
  return { workspaceId, ...destination };
});

export const previewSource = Effect.fn(function* (
  permission: ImportPermission,
  selection: WorkspaceSelection,
  input: SourceImport,
  matches: MatchesCredential,
) {
  if (typeof matches !== "function") return yield* Effect.fail(new UncheckedDisclosure());
  const session = yield* decodeSession(input);
  const client = yield* SqlClient.SqlClient;
  return yield* client.withTransaction(
    Effect.gen(function* () {
      const { workspaceId, workspace, lockAccess } = yield* lockDestination(permission, selection);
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
  const client = yield* SqlClient.SqlClient;
  return yield* client.withTransaction(
    Effect.gen(function* () {
      const { workspaceId, lockAccess } = yield* lockDestination(permission, selection);
      const current = yield* lockAccess;
      if (!isDeepStrictEqual(current, destination)) return yield* Effect.fail(new StalePreview());
      const { change: rechecked } = yield* compareSource(workspaceId, session);
      if (!isDeepStrictEqual(rechecked, change)) return yield* Effect.fail(new StalePreview());
      return yield* save(workspaceId, session, rechecked);
    }),
  );
});
