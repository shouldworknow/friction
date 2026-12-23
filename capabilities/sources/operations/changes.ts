import { requireDeveloper, type DeveloperAuthorization } from "@friction/access";
import { isDeepStrictEqual } from "node:util";
import { lockWorkspaceAccess } from "@friction/workspaces/locks";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import type { SourceImport } from "../core/source.ts";
import { compareSource, decodeSession, save } from "./history.ts";
import { disclosureError, type MatchesCredential } from "./disclosure.ts";

// Keep the redacted snapshot and grant IDs out of the preview's JSON representation.
const confirmation = Symbol("confirmation");
const stale = "The Workspace, its access or the Source changed. Preview the import again.";

type ImportPermission = DeveloperAuthorization<"ingestion.importCodex">;
const lockDestination = Effect.fn(function* (
  permission: ImportPermission,
  selection: WorkspaceSelection,
) {
  const workspaceId = yield* requireDeveloper(permission, "ingestion.importCodex");
  const destination = yield* lockWorkspaceAccess(workspaceId, selection);
  if (!destination) return yield* Effect.fail(stale);
  return destination;
});

export const previewSource = Effect.fn(function* (
  permission: ImportPermission,
  selection: WorkspaceSelection,
  input: SourceImport,
  matches: MatchesCredential,
) {
  if (typeof matches !== "function") return yield* Effect.fail(disclosureError);
  const session = yield* decodeSession(input);
  const client = yield* SqlClient.SqlClient;
  return yield* client.withTransaction(
    Effect.gen(function* () {
      const destination = yield* lockDestination(permission, selection);
      const { workspace, grants } = destination;
      const { change, disclosureRefs } = yield* compareSource(workspace.id, session, matches);
      return {
        workspace,
        clients: grants.map((grant) => grant.client),
        outcome: change.outcome,
        added: change.added,
        sourceId: change.existing?.id ?? null,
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
      const current = yield* lockDestination(permission, selection);
      if (!isDeepStrictEqual(current, destination)) return yield* Effect.fail(stale);
      const { id } = current.workspace;
      const { change: rechecked } = yield* compareSource(id, session);
      if (!isDeepStrictEqual(rechecked, change)) return yield* Effect.fail(stale);
      return yield* save(id, session, rechecked);
    }),
  );
});
