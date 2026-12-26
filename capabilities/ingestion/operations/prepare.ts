import type { InstallationAuthorization } from "@friction/access";
import type { SourceType } from "@friction/sources/core";
import { resolveWorkspace, type WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";
import type { TranscriptSelection } from "../integrations/transcript-file.ts";
import { claude } from "./claude/index.ts";
import { codex } from "./codex/index.ts";
import type { Detect } from "./redaction/index.ts";
import { authorizeReview, type AuthorizeImport, type openImportReviews } from "./reviews.ts";
import { prepareImport, type SessionFormat } from "./session/index.ts";

export const formats: Record<SourceType, SessionFormat> = { codex, claude };

/** Reads and masks a session, and starts a review of what an import would add. */
export function preparing(
  detect: Detect,
  reviews: Effect.Success<ReturnType<typeof openImportReviews>>,
) {
  return Effect.fn(function* (
    resolution: InstallationAuthorization<"workspaces.resolve">,
    authorize: AuthorizeImport,
    selection: WorkspaceSelection,
    type: SourceType,
    transcript: TranscriptSelection,
  ) {
    const workspace = yield* resolveWorkspace(resolution, selection);
    const permission = yield* authorizeReview(authorize, workspace.id);
    const projected = yield* Effect.promise(() =>
      prepareImport(formats[type], transcript, detect),
    ).pipe(Effect.flatMap(Effect.fromResult));
    using disclosure = projected.disclosure;
    const review = yield* reviews.prepare(
      permission,
      selection,
      projected.source,
      disclosure.matches,
    );
    return { review, projected };
  });
}

export type PrepareImport = ReturnType<typeof preparing>;
