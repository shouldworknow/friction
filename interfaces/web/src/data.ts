import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import type { Problem, RecordContent } from "../contract.ts";
import type { PageContext } from "./server.ts";

// Each function passes on what a page asks for. The server checks permissions behind it.
function from(context: PageContext | undefined) {
  if (!context) throw new Error("The server passed no data with this request.");
  return context.data;
}

const { Int, String, Struct, toStandardSchemaV1 } = Schema;
const positions = Schema.mutable(Schema.Array(Int));

const loadWorkspaces = createServerFn().handler(({ context }) => from(context).workspaces());
export const createWorkspace = createServerFn({ method: "POST" })
  .validator(toStandardSchemaV1(Struct({ name: String })))
  .handler(({ context, data }) => from(context).createWorkspace(data.name));

const loadSources = createServerFn()
  .validator(toStandardSchemaV1(Struct({ workspace: String })))
  .handler(async ({ context, data }) => (await from(context).sources(data.workspace)) ?? null);
const loadSource = createServerFn()
  .validator(toStandardSchemaV1(Struct({ workspace: String, source: String })))
  .handler(
    async ({ context, data }) => (await from(context).source(data.workspace, data.source)) ?? null,
  );
const loadRecords = createServerFn()
  .validator(toStandardSchemaV1(Struct({ workspace: String, source: String, positions })))
  .handler(({ context, data }) =>
    from(context).records(data.workspace, data.source, data.positions),
  );

const loadInvestigations = createServerFn()
  .validator(toStandardSchemaV1(Struct({ workspace: String })))
  .handler(
    async ({ context, data }) => (await from(context).investigations(data.workspace)) ?? null,
  );
const oneInvestigation = toStandardSchemaV1(Struct({ workspace: String, investigation: String }));
const loadInvestigation = createServerFn()
  .validator(oneInvestigation)
  .handler(
    async ({ context, data }) =>
      (await from(context).investigation(data.workspace, data.investigation)) ?? null,
  );
const asked = {
  question: Schema.NullOr(String),
  sources: Schema.mutable(Schema.Array(String)),
  analyst: Schema.Literals(["claude", "codex"]),
};
export const startInvestigation = createServerFn({ method: "POST" })
  .validator(toStandardSchemaV1(Struct({ workspace: String, ...asked })))
  .handler(({ context, data: { workspace, ...given } }) =>
    from(context).startInvestigation(workspace, given),
  );
export const startComparison = createServerFn({ method: "POST" })
  .validator(
    toStandardSchemaV1(
      Struct({
        workspace: String,
        investigation: String,
        finding: Int,
        change: String,
        after: Schema.mutable(Schema.Array(String)),
        analyst: asked.analyst,
      }),
    ),
  )
  .handler(({ context, data: { workspace, ...given } }) =>
    from(context).startComparison(workspace, given),
  );
export const stopInvestigation = createServerFn({ method: "POST" })
  .validator(oneInvestigation)
  .handler(({ context, data }) =>
    from(context).stopInvestigation(data.workspace, data.investigation),
  );
export const deleteInvestigation = createServerFn({ method: "POST" })
  .validator(oneInvestigation)
  .handler(({ context, data }) =>
    from(context).deleteInvestigation(data.workspace, data.investigation),
  );

const loadSessions = createServerFn()
  .validator(toStandardSchemaV1(Struct({ workspace: String, search: String })))
  .handler(({ context, data }) => from(context).sessions(data.workspace, data.search));
export const reviewSession = createServerFn({ method: "POST" })
  .validator(toStandardSchemaV1(Struct({ workspace: String, session: String })))
  .handler(({ context, data }) => from(context).review(data.workspace, data.session));
const loadReviewedRecords = createServerFn()
  .validator(toStandardSchemaV1(Struct({ review: String, positions })))
  .handler(({ context, data }) => from(context).reviewedRecords(data.review, data.positions));
export const keepReview = createServerFn({ method: "POST" })
  .validator(toStandardSchemaV1(Struct({ review: String })))
  .handler(({ context, data }) => from(context).keepReview(data.review));
export const confirmReview = createServerFn({ method: "POST" })
  .validator(toStandardSchemaV1(Struct({ review: String })))
  .handler(({ context, data }) => from(context).confirm(data.review));
export const cancelReview = createServerFn({ method: "POST" })
  .validator(toStandardSchemaV1(Struct({ review: String })))
  .handler(({ context, data }) => from(context).cancel(data.review));

export const workspacesQuery = queryOptions({
  queryKey: ["workspaces"],
  queryFn: () => loadWorkspaces(),
});

export const sourcesQuery = (workspace: string) =>
  queryOptions({
    queryKey: ["sources", workspace],
    queryFn: () => loadSources({ data: { workspace } }),
  });

export const sourceQuery = (workspace: string, source: string) =>
  queryOptions({
    queryKey: ["source", workspace, source],
    queryFn: () => loadSource({ data: { workspace, source } }),
  });

// A saved Record never changes.
const forGood = { staleTime: Number.POSITIVE_INFINITY };

export const recordsQuery = (workspace: string, source: string, wanted: number[]) =>
  queryOptions({
    queryKey: ["records", workspace, source, ...wanted],
    queryFn: async (): Promise<RecordContent[] | Problem> =>
      loadRecords({ data: { workspace, source, positions: wanted } }),
    ...forGood,
  });

// Someone waits for how an analysis ends, so look again while one is under way.
const soon = 2000;

export const investigationsQuery = (workspace: string) =>
  queryOptions({
    queryKey: ["investigations", workspace],
    queryFn: () => loadInvestigations({ data: { workspace } }),
    refetchInterval: ({ state: { data } }) =>
      data?.some(({ progress }) => progress === "underWay") === true && soon,
  });

export const investigationQuery = (workspace: string, investigation: string) =>
  queryOptions({
    queryKey: ["investigation", workspace, investigation],
    queryFn: () => loadInvestigation({ data: { workspace, investigation } }),
    refetchInterval: ({ state: { data } }) =>
      [data, ...(data?.checks ?? [])].some((one) => one?.progress === "underWay") && soon,
  });

export const sessionsQuery = (workspace: string, search: string) =>
  queryOptions({
    queryKey: ["sessions", workspace, search],
    queryFn: () => loadSessions({ data: { workspace, search } }),
    placeholderData: keepPreviousData,
    // Shows what was found so far, and looks further.
    refetchInterval: ({ state: { data } }) =>
      data !== undefined && "sessions" in data && data.unfinished ? 200 : false,
  });

/** Reads a session once, and again only when asked, so that a person imports what they reviewed. */
export const reviewQuery = (workspace: string, session: string) =>
  queryOptions({
    queryKey: ["review", workspace, session],
    queryFn: () => reviewSession({ data: { workspace, session } }),
    // A session that couldn't be read is worth another try as soon as a person comes back.
    staleTime: ({ state: { data } }) =>
      data !== undefined && "problem" in data ? 1000 : Number.POSITIVE_INFINITY,
    // The server keeps a review for longer than this after a person leaves it.
    gcTime: 60_000,
  });

export const reviewedRecordsQuery = (review: string, wanted: number[]) =>
  queryOptions({
    queryKey: ["reviewed", review, ...wanted],
    queryFn: async (): Promise<RecordContent[] | Problem> =>
      loadReviewedRecords({ data: { review, positions: wanted } }),
    ...forGood,
  });
