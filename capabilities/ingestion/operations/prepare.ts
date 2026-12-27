import type { SourceType } from "@friction/sources/core";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";
import type { TranscriptSelection } from "../integrations/transcript-file.ts";
import type { ImportPermission } from "./authorization.ts";
import { claude } from "./claude/index.ts";
import { codex } from "./codex/index.ts";
import type { Detect } from "./redaction/index.ts";
import type { StartReview } from "./reviews.ts";
import { prepareImport, type SessionFormat } from "./session/index.ts";

export const formats: Record<SourceType, SessionFormat> = { codex, claude };

/** Reads and masks a session, and starts a review of what an import would add. */
export function preparing(detect: Detect, startReview: StartReview) {
  return Effect.fn(function* (
    permission: ImportPermission,
    selection: WorkspaceSelection,
    type: SourceType,
    transcript: TranscriptSelection,
  ) {
    const projected = yield* Effect.promise(() =>
      prepareImport(formats[type], transcript, detect),
    ).pipe(Effect.flatMap(Effect.fromResult));
    using disclosure = projected.disclosure;
    const review = yield* startReview(permission, selection, projected.source, disclosure.matches);
    return { review, projected };
  });
}

export type PrepareImport = ReturnType<typeof preparing>;
