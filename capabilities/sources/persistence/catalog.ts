import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { Effect } from "effect";
import { type Expression, type RawBuilder, sql } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";
import type { Listing } from "../core/list-request.ts";
import type { SourceId } from "../core/source.ts";
import { db, query } from "./query.ts";

export function summaries(workspaceId: AuthorizedWorkspaceId) {
  return db
    .selectFrom("workspace_sources")
    .innerJoin("source_records", "source_id", "id")
    .select(["id", "type", "external_id as externalId"])
    .select(sql<number>`count(*)::int`.as("recordCount"))
    .where("workspace_id", "=", workspaceId)
    .groupBy("id");
}

// A sum is a bigint, which arrives as text.
const characters = sql<string>`sum(length(record::text))`.as("characters");

/** The last position to count in each Source that doesn't count in full. */
export type Ends = ReadonlyMap<SourceId, number>;

/** How much each of these Sources holds, or every Source, measured as the text of its Records. */
export function volumes(
  workspaceId: AuthorizedWorkspaceId,
  ids: readonly SourceId[] | undefined,
  ends: Ends,
) {
  const sizes = summaries(workspaceId)
    .select(characters)
    .orderBy("id")
    .where((eb) =>
      eb.and(
        [...ends].map(([id, end]) =>
          eb.or([eb("id", "!=", id), eb("position", "<=", String(end))]),
        ),
      ),
    );
  return query(ids ? sizes.where("id", "in", ids) : sizes);
}

/** Which of these Sources the Workspace has. */
export function existing(workspaceId: AuthorizedWorkspaceId, ids: readonly SourceId[]) {
  return query(
    db
      .selectFrom("workspace_sources")
      .where("workspace_id", "=", workspaceId)
      .where("id", "in", ids)
      .select("id"),
  );
}

// Session timestamps are normalized to UTC ISO strings on import. Aggregate only
// the discovery metadata here, keeping conversation bodies out of the catalog.
function catalogQuery(workspaceId: AuthorizedWorkspaceId) {
  return summaries(workspaceId).select([
    sql<string | null>`min(record->>'timestamp')`.as("startedAt"),
    sql<string | null>`max(record->>'timestamp')`.as("endedAt"),
    sql<string[]>`coalesce(jsonb_agg(distinct record->>'server' order by record->>'server')
 filter (where record->>'kind' = 'action'), '[]'::jsonb)`.as("servers"),
  ]);
}

export function loadCatalog(workspaceId: AuthorizedWorkspaceId, id?: SourceId) {
  const catalog = catalogQuery(workspaceId).select(characters);
  if (id !== undefined) return query(catalog.where("id", "=", id));
  return query(catalog.orderBy(sql`max(record->>'timestamp') desc nulls last`).orderBy("id"));
}

// Every Action has one Feedback, so counting them needs no join.
const count = (condition: RawBuilder<boolean>) =>
  sql<number>`(count(*) filter (where ${condition}))::int`;

/** What a person recognizes each session by, latest first. Every Source unless some are named. */
export function loadOverviews(workspaceId: AuthorizedWorkspaceId, ids?: readonly SourceId[]) {
  const overviews = catalogQuery(workspaceId).select([
    count(sql`record->>'kind' = 'action'`).as("calls"),
    count(sql`record->>'kind' = 'feedback' and record->>'status' = 'failed'`).as("failedCalls"),
    sql<string | null>`(array_agg(left(record->>'text', 1000) order by position)
 filter (where record->>'kind' = 'request'))[1]`.as("firstRequest"),
  ]);
  const latestFirst = overviews
    .orderBy(sql`min(record->>'timestamp') desc nulls last`)
    .orderBy("id");
  return query(ids ? latestFirst.where("id", "in", ids) : latestFirst);
}

// Feedback can arrive out of order. Resolve its Action by Source and
// position before counting failures, even when two servers share tool names.
function callsByServer(sourceId: Expression<SourceId>) {
  return (
    db
      // Row-level security keeps a JSON expression out of an index lookup, which would compare every
      // Feedback with every Action. Extract the position before joining.
      .with(
        (cte) => cte("feedback").materialized(),
        () =>
          db
            .selectFrom("source_records")
            .where("source_id", "=", sourceId)
            .where(sql<boolean>`record->>'kind' = 'feedback'`)
            .select([
              "source_id",
              sql<string>`(record->>'actionPosition')::bigint`.as("actionPosition"),
              sql<string>`record->>'status'`.as("status"),
            ]),
      )
      .selectFrom("feedback")
      .innerJoin("source_records as action", (join) =>
        join
          .onRef("action.source_id", "=", "feedback.source_id")
          .onRef("action.position", "=", "feedback.actionPosition"),
      )
      .select([
        sql<string>`action.record->>'server'`.as("server"),
        sql<number>`count(*)::int`.as("callCount"),
        sql<number>`count(*) filter (where status = 'failed')::int`.as("failedCallCount"),
        sql<number>`count(distinct action.record->>'tool')::int`.as("toolCount"),
      ])
      .groupBy("server")
      .orderBy("server")
  );
}

function matchingSources(workspaceId: AuthorizedWorkspaceId, filter: Listing) {
  let catalog = catalogQuery(workspaceId).select([
    sql<number>`count(distinct record->>'turn')::int`.as("turnCount"),
    sql<string[]>`jsonb_agg(distinct record->>'kind' order by record->>'kind')`.as("recordKinds"),
  ]);
  if (filter.server !== undefined)
    catalog = catalog.having(sql<boolean>`bool_or(record->>'server' = ${filter.server})`);
  if (filter.from !== undefined)
    catalog = catalog.having(sql<boolean>`max(record->>'timestamp') >= ${filter.from}`);
  if (filter.to !== undefined)
    catalog = catalog.having(sql<boolean>`min(record->>'timestamp') <= ${filter.to}`);
  return catalog;
}

/** Every MCP server that a Source of the Workspace called, in the order a Source lists its own. */
export function recordedServers(workspaceId: AuthorizedWorkspaceId) {
  return query(
    db
      .selectFrom("workspace_sources")
      .innerJoin("source_records", "source_id", "id")
      .where("workspace_id", "=", workspaceId)
      .where(sql<boolean>`record->>'kind' = 'action'`)
      .select(sql<string>`record->>'server'`.as("server"))
      .distinct()
      .orderBy("server"),
  );
}

// Count and page the same snapshot, including when the offset is past the end.
// Only compute call statistics for the returned page.
export const discover = Effect.fn(function* (workspaceId: AuthorizedWorkspaceId, filter: Listing) {
  const offset = filter.offset ?? 0;
  const [result] = yield* query(
    db
      .with("matches", () => matchingSources(workspaceId, filter))
      .selectFrom("matches")
      .select((eb) => [
        sql<number>`count(*)::int`.as("total"),
        jsonArrayFrom(
          eb
            .selectFrom("matches")
            .select([
              "id",
              "type",
              "startedAt",
              "endedAt",
              "servers",
              "recordKinds",
              "recordCount",
              "turnCount",
              jsonArrayFrom(callsByServer(eb.ref("matches.id"))).as("serverStats"),
            ])
            .orderBy("endedAt", (order) => order.desc().nullsLast())
            .orderBy("id")
            .limit(20)
            .offset(offset),
        ).as("sources"),
      ]),
  );
  if (!result) return { sources: [], total: 0, nextOffset: null };
  const next = offset + result.sources.length;
  return { ...result, nextOffset: next < result.total ? next : null };
});
