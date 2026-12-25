import type { Developer } from "@friction/access";
import { resolveWorkspace } from "@friction/workspaces";
import { removeSource, sourceCatalog, readSourcePage } from "@friction/sources";
import { fillPage } from "@friction/sources/core";
import { Effect } from "effect";
import type { SourcesRequest } from "./contract.ts";

export const manageSources = Effect.fn(function* (
  request: typeof SourcesRequest.Type,
  developer: Developer,
) {
  const { id: workspaceId, name: workspace } = yield* resolveWorkspace(
    developer.installation("workspaces.resolve"),
    request.selection,
  );
  const missing = { kind: "SourceMissing", workspace } as const;
  switch (request.action) {
    case "list":
      return {
        workspace,
        sources: yield* sourceCatalog(developer.authorize("sources.list", workspaceId)),
      };
    case "describe": {
      const [source] = yield* sourceCatalog(
        developer.authorize("sources.list", workspaceId),
        request.id,
      );
      if (!source) return yield* Effect.fail(missing);
      return { workspace, source };
    }
    case "remove": {
      const removed = yield* removeSource(
        developer.authorize("sources.remove", workspaceId),
        request.id,
        {
          selection: request.selection,
          recordCount: request.recordCount,
        },
      ).pipe(
        Effect.catchTag("StaleRemoval", () =>
          Effect.fail("The Workspace or Source changed. Review it again before removing it."),
        ),
      );
      if (!removed) return yield* Effect.fail(missing);
      return { removed: request.id };
    }
    case "show": {
      const rows = yield* readSourcePage(
        developer.authorize("sources.read", workspaceId),
        request.id,
        request.position,
        request.through,
      ).pipe(
        Effect.catchTag("UnreadableRecord", () =>
          Effect.fail(
            "This version of Friction can't read a saved Record in this Source. Update Friction, or remove the Source and import the session again.",
          ),
        ),
      );
      const page = sourcePage(rows);
      if (!page) return yield* Effect.fail(missing);
      return page;
    }
    default:
      throw new Error("Unknown Source operation.");
  }
});

// Ten large Records together could exceed the developer client's response limit.
function sourcePage(rows: Effect.Success<ReturnType<typeof readSourcePage>>) {
  const [first, ...rest] = rows.map(
    ({ ref, importerVersion, redactionVersion, position: _position, ...record }) => ({
      ref,
      importerVersion,
      redactionVersion,
      record,
    }),
  );
  return first && fillPage([first, ...rest], 64 * 1024);
}
