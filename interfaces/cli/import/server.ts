import type { Developer } from "@friction/access";
import { openSessionImports } from "@friction/ingestion";
import { Effect } from "effect";
import type { ImportRequest } from "./contract.ts";

export const importService = Effect.fn(function* () {
  const imports = yield* openSessionImports();
  return Effect.fn(
    function* (request: typeof ImportRequest.Type, developer: Developer) {
      const authorize = (id: string) => developer.authorize("ingestion.importSession", id);
      if (request.action !== "preview") return yield* imports.review(authorize, request);
      return yield* imports.preview(
        developer.installation("workspaces.resolve"),
        authorize,
        request.selection,
        request.type,
        request.transcript,
      );
    },
    (effect) =>
      Effect.catchTags(effect, {
        InvalidSource: () => Effect.fail("Invalid redacted Source."),
        RecordTooLarge: () => Effect.fail("A Record is too large to read back safely."),
        StalePreview: () =>
          Effect.fail("The Workspace, its access or the Source changed. Preview the import again."),
        UncheckedDisclosure: () => Effect.fail("Cannot check saved Records for prior disclosure."),
        UnreadableRecord: () => Effect.fail("Invalid saved Record."),
      }),
  );
});
