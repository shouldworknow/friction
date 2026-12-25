import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { Effect } from "effect";
import { sql } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";
import type { SourceId } from "../core/source.ts";
import { db, query } from "./query.ts";

export const identity = ["id", "type", "external_id as externalId"] as const;

export function summaries(workspaceId: AuthorizedWorkspaceId) {
  return db
    .selectFrom("workspace_sources")
    .innerJoin("source_records", "source_id", "id")
    .select(identity)
    .select(sql<number>`count(*)::int`.as("recordCount"))
    .where("workspace_id", "=", workspaceId)
    .groupBy("id");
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
  const catalog = catalogQuery(workspaceId);
  if (id !== undefined) return query(catalog.where("id", "=", id));
  return query(catalog.orderBy(sql`max(record->>'timestamp') desc nulls last`).orderBy("id"));
}

// Feedback can arrive out of order. Resolve its Action by Source and
// position before counting failures, even when two servers share tool names.
const calls = db
  .selectFrom("source_records as feedback")
  .innerJoin("source_records as action", (join) =>
    join
      .onRef("action.source_id", "=", "feedback.source_id")
      .on("action.position", "=", sql<string>`(feedback.record->>'actionPosition')::bigint`),
  )
  .where(sql<boolean>`feedback.record->>'kind' = 'feedback'`)
  .select([
    sql<string>`action.record->>'server'`.as("server"),
    sql<number>`count(*)::int`.as("callCount"),
    sql<number>`count(*) filter (where feedback.record->>'status' = 'failed')::int`.as(
      "failedCallCount",
    ),
    sql<number>`count(distinct action.record->>'tool')::int`.as("toolCount"),
  ])
  .groupBy("server");

export type DiscoveryFilter = {
  server?: string;
  from: string | undefined;
  to: string | undefined;
  offset?: number;
};

function matchingSources(workspaceId: AuthorizedWorkspaceId, filter: DiscoveryFilter) {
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

// Count and page the same snapshot, including when the offset is past the end.
// Only compute call statistics for the returned page.
export const discover = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  filter: DiscoveryFilter,
) {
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
              jsonArrayFrom(
                calls.where("feedback.source_id", "=", eb.ref("matches.id")).orderBy("server"),
              ).as("serverStats"),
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
