import type { InstallationAuthorization } from "@friction/access";
import { resolveWorkspace, type WorkspaceSelection } from "@friction/workspaces";
import type { SourceType } from "@friction/sources/core";
import { Effect } from "effect";
import type { TranscriptSelection } from "../integrations/transcript-file.ts";
import { claude } from "./claude/index.ts";
import { codex } from "./codex/index.ts";
import { credentialScanner } from "./redaction/index.ts";
import { authorizeReview, openImportReviews, type AuthorizeImport } from "./reviews.ts";
import { prepareImport, type SessionFormat } from "./session/index.ts";
import { latestSessions } from "./session/latest.ts";

const formats: Record<SourceType, SessionFormat> = { codex, claude };

export const openSessionImports = Effect.fn(function* () {
  const scanner = credentialScanner();
  yield* Effect.addFinalizer(() => Effect.promise(scanner.close));
  const reviews = yield* openImportReviews();
  const preview = Effect.fn(function* (
    resolution: InstallationAuthorization<"workspaces.resolve">,
    authorize: AuthorizeImport,
    selection: WorkspaceSelection,
    type: SourceType,
    transcript: TranscriptSelection,
  ) {
    const workspace = yield* resolveWorkspace(resolution, selection);
    const permission = yield* authorizeReview(authorize, workspace.id);
    const projected = yield* Effect.promise(() =>
      prepareImport(formats[type], transcript, scanner.detect),
    ).pipe(Effect.flatMap(Effect.fromResult));
    using disclosure = projected.disclosure;
    const review = yield* reviews.prepare(
      permission,
      selection,
      projected.source,
      disclosure.matches,
    );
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
  return { preview, review: reviews.handle, sessions };
});
