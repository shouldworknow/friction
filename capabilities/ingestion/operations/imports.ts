import type { InstallationAuthorization } from "@friction/access";
import { resolveWorkspace, type WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";
import { CodexSelectionError, type CodexSelection } from "../integrations/codex-selection.ts";
import { prepareCodexImport, CodexSourceError } from "./codex/index.ts";
import { credentialScanner, DisclosureCheck } from "./redaction/index.ts";
import { authorizeReview, openImportReviews, type AuthorizeImport } from "./reviews.ts";

export const openCodexImports = Effect.fn(function* () {
  const scanner = credentialScanner();
  yield* Effect.addFinalizer(() => Effect.promise(scanner.close));
  const reviews = yield* openImportReviews();
  const preview = Effect.fn(function* (
    resolution: InstallationAuthorization<"workspaces.resolve">,
    authorize: AuthorizeImport,
    selection: WorkspaceSelection,
    transcript: CodexSelection,
  ) {
    const workspace = yield* resolveWorkspace(resolution, selection);
    const permission = yield* authorizeReview(authorize, workspace.id);
    using disclosure = new DisclosureCheck();
    const projected = yield* Effect.tryPromise({
      try: () => prepareCodexImport(transcript, scanner.detect, disclosure),
      catch: (error) =>
        error instanceof CodexSelectionError || error instanceof CodexSourceError
          ? error.message
          : "Cannot prepare this Codex session.",
    });
    const review = yield* reviews.prepare(
      permission,
      selection,
      projected.source,
      disclosure.matches,
    );
    const { servers, completedTurns, omittedTurns, pendingTurns, source } = projected;
    return {
      ...review,
      sessionId: source.externalId,
      servers,
      completedTurns,
      omittedTurns,
      pendingTurns,
    };
  });
  return { preview, review: reviews.handle };
});
