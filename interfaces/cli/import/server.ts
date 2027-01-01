import type { openSessionImports } from "@friction/ingestion";
import { Effect } from "effect";
import { route } from "../routes.ts";
import { importContract } from "./contract.ts";

export type Imports = Effect.Success<ReturnType<typeof openSessionImports>>;

export const importRoute = ({ preview, sessions, reviews }: Imports) =>
  route(importContract, (developer) => ({
    preview: ({ selection, type, transcript }) => preview(developer, selection, type, transcript),
    sessions: ({ selection, type, agentHome, directory }) =>
      sessions(developer, selection, type, { agentHome, directory }),
    inspect: ({ previewId, offset }) => reviews.inspect(developer, previewId, offset),
    continue: ({ previewId }) =>
      Effect.as(reviews.keepOpen(developer, previewId), { active: true }),
    confirm: ({ previewId }) => reviews.confirm(developer, previewId),
    cancel: ({ previewId }) => Effect.as(reviews.cancel(developer, previewId), { cancelled: true }),
  }));
