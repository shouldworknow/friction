import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import type { Problem, RecordContent } from "../../contract.ts";
import { from } from "../page-context.ts";

const { Int, String, Struct, toStandardSchemaV1 } = Schema;

const loadSessions = createServerFn()
  .validator(toStandardSchemaV1(Struct({ workspace: String, search: String })))
  .handler(({ context, data }) => from(context).sessions(data.workspace, data.search));
export const reviewSession = createServerFn({ method: "POST" })
  .validator(toStandardSchemaV1(Struct({ workspace: String, session: String })))
  .handler(({ context, data }) => from(context).review(data.workspace, data.session));
const loadReviewedRecords = createServerFn()
  .validator(
    toStandardSchemaV1(Struct({ review: String, positions: Schema.mutable(Schema.Array(Int)) })),
  )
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
    // What a review holds never changes.
    staleTime: Number.POSITIVE_INFINITY,
  });
