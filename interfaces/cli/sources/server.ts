import type { Developer } from "@friction/access";
import { resolveWorkspace } from "@friction/workspaces";
import { removeSource, sourceCatalog, readSourcePage } from "@friction/sources";
import { fillPage, type SourceId } from "@friction/sources/core";
import { Effect, Match } from "effect";
import { SourceMissing, type SourcesRequest } from "./contract.ts";

type Request<Action> = Extract<typeof SourcesRequest.Type, { action: Action }>;

export const manageSources = Effect.fn(function* (
  request: typeof SourcesRequest.Type,
  developer: Developer,
) {
  const { id: workspaceId, name: workspace } = yield* resolveWorkspace(
    developer.installation("workspaces.resolve"),
    request.selection,
  );
  const missing = new SourceMissing({ workspace });
  const catalog = (id?: SourceId) =>
    sourceCatalog(developer.authorize("sources.list", workspaceId), id);

  const describe = Effect.fn(function* ({ id }: Request<"describe">) {
    const [source] = yield* catalog(id);
    if (!source) return yield* Effect.fail(missing);
    return { workspace, source };
  });

  const remove = Effect.fn(function* ({ id, selection, recordCount }: Request<"remove">) {
    const permission = developer.authorize("sources.remove", workspaceId);
    const removed = yield* removeSource(permission, id, { selection, recordCount });
    if (!removed) return yield* Effect.fail(missing);
    return { removed: id };
  });

  const show = Effect.fn(function* ({ id, position, through }: Request<"show">) {
    const permission = developer.authorize("sources.read", workspaceId);
    const page = sourcePage(yield* readSourcePage(permission, id, position, through));
    if (!page) return yield* Effect.fail(missing);
    return page;
  });

  return yield* Match.value(request).pipe(
    Match.discriminatorsExhaustive("action")({
      list: () => Effect.map(catalog(), (sources) => ({ workspace, sources })),
      describe,
      remove,
      show,
    }),
  );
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
