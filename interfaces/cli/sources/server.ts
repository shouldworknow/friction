import type { Developer } from "@friction/access";
import { resolveWorkspace } from "@friction/workspaces";
import { removeSource, sourceCatalog, readSourcePage } from "@friction/sources";
import { Effect } from "effect";
import type { SourcesRequest } from "./contract.ts";

export const manageSources = Effect.fn(function* (request: SourcesRequest, developer: Developer) {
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
      );
      if (!rows.length) return yield* Effect.fail(missing);
      return sourcePage(rows);
    }
    default:
      throw new Error("Unknown Source operation.");
  }
});

function sourcePage(rows: Effect.Success<ReturnType<typeof readSourcePage>>) {
  // Keep a large Record intact on a page of its own. Ten large Records
  // together could exceed the developer client's response limit.
  const page = [];
  let bytes = 0;
  for (const { ref, importerVersion, redactionVersion, position: _position, ...record } of rows) {
    const item = { ref, importerVersion, redactionVersion, record };
    bytes += Buffer.byteLength(JSON.stringify(item));
    if (page.length && bytes > 64 * 1024) break;
    page.push(item);
  }
  return page;
}
