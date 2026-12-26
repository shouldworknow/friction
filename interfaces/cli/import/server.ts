import type { Developer } from "@friction/access";
import type { openSessionImports } from "@friction/ingestion";
import type { Effect } from "effect";
import type { ImportRequest } from "./contract.ts";

export type Imports = Effect.Success<ReturnType<typeof openSessionImports>>;

export const manageImports =
  (imports: Imports) => (request: typeof ImportRequest.Type, developer: Developer) => {
    const authorize = (id: string) => developer.authorize("ingestion.importSession", id);
    if (request.action === "preview")
      return imports.preview(
        developer.installation("workspaces.resolve"),
        authorize,
        request.selection,
        request.type,
        request.transcript,
      );
    if (request.action === "sessions")
      return imports.sessions(
        developer.installation("workspaces.resolve"),
        authorize,
        request.selection,
        request.type,
        request,
      );
    return imports.review(authorize, request);
  };
