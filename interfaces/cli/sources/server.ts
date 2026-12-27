import type { Developer } from "@friction/access";
import { deleteInvestigation, listFindingsCiting } from "@friction/investigations";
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

  const describe = Effect.fn(function* ({ id }: Pick<Request<"describe">, "id">) {
    const [source] = yield* catalog(id);
    if (!source) return yield* Effect.fail(missing);
    return { workspace, source };
  });

  const reviewRemoval = Effect.fn(function* ({ id }: Request<"reviewRemoval">) {
    const permission = developer.authorize("investigations.read", workspaceId);
    const described = yield* describe({ id });
    return { ...described, investigations: yield* listFindingsCiting(permission, id) };
  });

  const remove = Effect.fn(function* (removal: Request<"remove">) {
    const { id, selection, recordCount, investigations } = removal;
    const permission = developer.authorize("sources.remove", workspaceId);
    const removed = yield* removeSource(permission, id, { selection, recordCount });
    if (!removed) return yield* Effect.fail(missing);
    const deletion = developer.authorize("investigations.delete", workspaceId);
    yield* Effect.forEach(investigations, (one) =>
      // Those with Findings are done, so none that a person was asked about is under way.
      Effect.catchTag(deleteInvestigation(deletion, one), "InvestigationUnderWay", () =>
        Effect.succeed(false),
      ),
    );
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
      reviewRemoval,
      remove,
      show,
    }),
  );
});

// Ten large Records together could exceed the developer client's response limit.
function sourcePage([first, ...rest]: Effect.Success<ReturnType<typeof readSourcePage>>) {
  return first && fillPage([first, ...rest], 64 * 1024);
}
