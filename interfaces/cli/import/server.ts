import type { Developer } from "@friction/access";
import { openCodexImports } from "@friction/ingestion";
import { Effect } from "effect";
import type { ImportRequest, Summary } from "./contract.ts";

export const importService = Effect.fn(function* () {
  const imports = yield* openCodexImports();
  return Effect.fn(function* (request: typeof ImportRequest.Type, developer: Developer) {
    const authorize = (id: string) => developer.authorize("ingestion.importCodex", id);
    if (request.action !== "preview") return yield* imports.review(authorize, request);
    const summary = yield* imports.preview(
      developer.installation("workspaces.resolve"),
      authorize,
      request.selection,
      request.transcript,
    );
    return summary satisfies typeof Summary.Type;
  });
});
