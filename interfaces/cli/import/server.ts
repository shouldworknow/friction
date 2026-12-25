import type { Developer } from "@friction/access";
import { openSessionImports } from "@friction/ingestion";
import { Effect } from "effect";
import type { ImportRequest, Summary } from "./contract.ts";

export const importService = Effect.fn(function* () {
  const imports = yield* openSessionImports();
  return Effect.fn(function* (request: typeof ImportRequest.Type, developer: Developer) {
    const authorize = (id: string) => developer.authorize("ingestion.importSession", id);
    if (request.action !== "preview") return yield* imports.review(authorize, request);
    const summary = yield* imports.preview(
      developer.installation("workspaces.resolve"),
      authorize,
      request.selection,
      request.type,
      request.transcript,
    );
    return summary satisfies typeof Summary.Type;
  });
});
