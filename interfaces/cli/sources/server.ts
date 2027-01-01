import { removeSourceAndInvestigations, reviewSourceRemoval } from "@friction/investigations";
import { sourceCatalog, readSourcePage } from "@friction/sources";
import { fillPage, type SourceId } from "@friction/sources/core";
import { Effect } from "effect";
import { workspaceRoute } from "../routes.ts";
import { SourceMissing, sourcesContract } from "./contract.ts";

type Request<Action extends keyof typeof sourcesContract.actions> =
  (typeof sourcesContract.actions)[Action]["request"]["Type"];

export const sourcesRoute = workspaceRoute(sourcesContract, (developer, { name: workspace }) => {
  const missing = new SourceMissing({ workspace });
  const catalog = (id?: SourceId) => sourceCatalog(developer, id);

  const describe = Effect.fn(function* ({ id }: Pick<Request<"describe">, "id">) {
    const [source] = yield* catalog(id);
    if (!source) return yield* Effect.fail(missing);
    return { workspace, source };
  });

  const reviewRemoval = Effect.fn(function* ({ id }: Request<"reviewRemoval">) {
    const described = yield* describe({ id });
    return { ...described, ...(yield* reviewSourceRemoval(developer, id)) };
  });

  const remove = Effect.fn(function* (removal: Request<"remove">) {
    const { id, selection, recordCount, investigations } = removal;
    const reviewed = { selection, recordCount, investigations };
    const removed = yield* removeSourceAndInvestigations(developer, id, reviewed);
    if (!removed) return yield* Effect.fail(missing);
    return { removed: id, ...removed };
  });

  const show = Effect.fn(function* ({ id, position, through }: Request<"show">) {
    const page = sourcePage(yield* readSourcePage(developer, id, position, through));
    if (!page) return yield* Effect.fail(missing);
    return page;
  });

  return {
    list: () => Effect.map(catalog(), (sources) => ({ workspace, sources })),
    describe,
    reviewRemoval,
    remove,
    show,
  };
});

// Ten large Records together could exceed the developer client's response limit.
function sourcePage([first, ...rest]: Effect.Success<ReturnType<typeof readSourcePage>>) {
  return first && fillPage([first, ...rest], 64 * 1024);
}
