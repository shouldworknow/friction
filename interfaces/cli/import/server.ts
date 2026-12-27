import type { openSessionImports } from "@friction/ingestion";
import { Effect } from "effect";
import { route } from "../routes.ts";
import { importContract } from "./contract.ts";

export type Imports = Effect.Success<ReturnType<typeof openSessionImports>>;

export const importRoute = ({ preview, sessions, reviews }: Imports) =>
  route(importContract, (developer) => {
    const resolution = developer.installation("workspaces.resolve");
    const authorize = (id: string) => developer.authorize("ingestion.importSession", id);

    return {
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
    };
  });
