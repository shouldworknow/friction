import type { InstallationAuthorization } from "@friction/access";
import type { SourceType } from "@friction/sources/core";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";
import type { TranscriptSelection } from "../integrations/transcript-file.ts";
import { authorizeSelection, type AuthorizeImport } from "./authorization.ts";
import { importsFromEverywhere } from "./everywhere.ts";
import { credentialScanner } from "./redaction/index.ts";
import { formats, preparing } from "./prepare.ts";
import { openImportReviews } from "./reviews.ts";
import { latestSessions } from "./session/latest.ts";

export const openSessionImports = Effect.fn(function* () {
  const scanner = credentialScanner();
  yield* Effect.addFinalizer(() => Effect.promise(scanner.close));
  const { start, ...reviews } = yield* openImportReviews();
  const prepare = preparing(scanner.detect, start);

  const preview = Effect.fn(function* (
    resolution: InstallationAuthorization<"workspaces.resolve">,
    authorize: AuthorizeImport,
    selection: WorkspaceSelection,
    type: SourceType,
    transcript: TranscriptSelection,
  ) {
    const { permission } = yield* authorizeSelection(resolution, authorize, selection);
    const { review, projected } = yield* prepare(permission, selection, type, transcript);
    const { servers, completedTurns, omittedTurns, pendingTurns, source } = projected;
    return {
      ...review,
      type: source.type,
      sessionId: source.externalId,
      servers,
      completedTurns,
      omittedTurns,
      pendingTurns,
    };
  });

  const sessions = Effect.fn(function* (
    resolution: InstallationAuthorization<"workspaces.resolve">,
    authorize: AuthorizeImport,
    selection: WorkspaceSelection,
    type: SourceType,
    place: { agentHome: string; directory: string },
  ) {
    const { workspace } = yield* authorizeSelection(resolution, authorize, selection);
    const found = yield* Effect.promise(() =>
      latestSessions(formats[type], place.agentHome, place.directory, scanner.detect),
    ).pipe(Effect.flatMap(Effect.fromResult));
    return { workspace, ...found };
  });

  return {
    /** Makes the first import on a computer quicker, if it runs well before. */
    prepare: Effect.promise(scanner.prepare),
    preview,
    sessions,
    everywhere: importsFromEverywhere(scanner.detect, prepare),
    reviews,
  };
});
