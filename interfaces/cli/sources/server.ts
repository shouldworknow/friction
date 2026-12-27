import type { Developer } from "@friction/access";
import { logUnexpected } from "@friction/diagnostics";
import {
  deleteInvestigation,
  listFindingsCiting,
  listInvestigations,
} from "@friction/investigations";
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

  const citing = (id: SourceId) =>
    listFindingsCiting(developer.authorize("investigations.read", workspaceId), id);

  const reviewRemoval = Effect.fn(function* ({ id }: Request<"reviewRemoval">) {
    const described = yield* describe({ id });
    const all = yield* listInvestigations(developer.authorize("investigations.list", workspaceId));
    const isUnderWay = all.some(({ progress }) => progress === "underWay");
    return { ...described, investigations: yield* citing(id), isUnderWay };
  });

  const remove = Effect.fn(function* (removal: Request<"remove">) {
    const { id, selection, recordCount, investigations } = removal;
    const permission = developer.authorize("sources.remove", workspaceId);
    const removed = yield* removeSource(permission, id, { selection, recordCount });
    if (!removed) return yield* Effect.fail(missing);
    const deletion = developer.authorize("investigations.delete", workspaceId);
    // The Source is gone, so one that can't be deleted must not hide what became of the others.
    const deletions = yield* Effect.forEach(investigations, (one) =>
      deleteInvestigation(deletion, one).pipe(
        logUnexpected("investigations.delete", () => false),
        Effect.orElseSucceed(() => false),
      ),
    );
    const deleted = deletions.filter(Boolean).length;
    const remaining = yield* citing(id).pipe(
      logUnexpected("investigations.read", () => false),
      Effect.orElseSucceed(() => null),
    );
    return { removed: id, deleted, remaining };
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
