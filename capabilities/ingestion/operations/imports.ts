import type { InstallationAuthorization } from "@friction/access";
import { resolveWorkspace, type WorkspaceSelection } from "@friction/workspaces";
import type { SourceType } from "@friction/sources/core";
import { Effect } from "effect";
import { importsFromEverywhere } from "./everywhere.ts";
import { credentialScanner } from "./redaction/index.ts";
import { authorizeReview, openImportReviews, type AuthorizeImport } from "./reviews.ts";
import { formats, preparing } from "./prepare.ts";
import { latestSessions } from "./session/latest.ts";

export const openSessionImports = Effect.fn(function* () {
  const scanner = credentialScanner();
  yield* Effect.addFinalizer(() => Effect.promise(scanner.close));
  const reviews = yield* openImportReviews();
  const prepare = preparing(scanner.detect, reviews);

  const preview = Effect.fn(function* (...request: Parameters<typeof prepare>) {
    const { review, projected } = yield* prepare(...request);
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
    const workspace = yield* resolveWorkspace(resolution, selection);
    yield* authorizeReview(authorize, workspace.id);
    const found = yield* Effect.promise(() =>
      latestSessions(formats[type], place.agentHome, place.directory, scanner.detect),
    ).pipe(Effect.flatMap(Effect.fromResult));
    return { workspace: workspace.name, ...found };
  });

  const everywhere = importsFromEverywhere(scanner.detect, prepare);
  return {
    /** Makes the first import on a computer quicker, if it runs well before. */
    prepare: Effect.promise(scanner.prepare),
    preview,
    review: reviews.handle,
    sessions,
    everywhere: { ...everywhere, read: reviews.read, confirm: reviews.confirm },
  };
});
