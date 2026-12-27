import type { Developer } from "@friction/access";
import type { openSessionImports } from "@friction/ingestion";
import { Effect, Match } from "effect";
import type { ImportRequest } from "./contract.ts";

export type Imports = Effect.Success<ReturnType<typeof openSessionImports>>;

export const manageImports =
  ({ preview, sessions, reviews }: Imports) =>
  (request: typeof ImportRequest.Type, developer: Developer) => {
    const resolution = developer.installation("workspaces.resolve");
    const authorize = (id: string) => developer.authorize("ingestion.importSession", id);

    return Match.value(request).pipe(
      Match.discriminatorsExhaustive("action")({
        preview: ({ selection, type, transcript }) =>
          preview(resolution, authorize, selection, type, transcript),
        sessions: ({ selection, type, agentHome, directory }) =>
          sessions(resolution, authorize, selection, type, { agentHome, directory }),
        inspect: ({ previewId, offset }) => reviews.inspect(authorize, previewId, offset),
        continue: ({ previewId }) =>
          Effect.as(reviews.keepOpen(authorize, previewId), { active: true }),
        confirm: ({ previewId }) => reviews.confirm(authorize, previewId),
        cancel: ({ previewId }) =>
          Effect.as(reviews.cancel(authorize, previewId), { cancelled: true }),
      }),
    );
  };
