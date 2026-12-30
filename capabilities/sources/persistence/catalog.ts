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

// The sum of a bigint arrives as text.
const characters = sql<string>`sum(characters)`.as("characters");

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

// Aggregate only what has a column, because reading a Record unpacks its whole payload.
function catalogQuery(workspaceId: AuthorizedWorkspaceId) {
  return summaries(workspaceId).select([
    sql<string | null>`min(happened_at)`.as("startedAt"),
    sql<string | null>`max(happened_at)`.as("endedAt"),
    sql<string[]>`coalesce(jsonb_agg(distinct server order by server)
 filter (where kind = 'action'), '[]'::jsonb)`.as("servers"),
  ]);
}

export function loadCatalog(workspaceId: AuthorizedWorkspaceId, id?: SourceId) {
  const catalog = catalogQuery(workspaceId).select(characters);
  if (id !== undefined) return query(catalog.where("id", "=", id));
  return query(catalog.orderBy(sql`max(happened_at) desc nulls last`).orderBy("id"));
}

// Every Action has one Feedback, so counting them needs no join.
const count = (condition: RawBuilder<boolean>) =>
  sql<number>`(count(*) filter (where ${condition}))::int`;

// Finds the one Record to read first, so no other is unpacked.
const firstRequest = sql<string | null>`(select left(record->>'text', 1000)
 from source_records where source_id = workspace_sources.id and kind = 'request'
 order by position limit 1)`;

/** What a person recognizes each session by, latest first. Every Source unless some are named. */
export function loadOverviews(workspaceId: AuthorizedWorkspaceId, ids?: readonly SourceId[]) {
  const overviews = catalogQuery(workspaceId).select([
    count(sql`kind = 'action'`).as("calls"),
    count(sql`kind = 'feedback' and status = 'failed'`).as("failedCalls"),
    firstRequest.as("firstRequest"),
  ]);
  const latestFirst = overviews.orderBy(sql`min(happened_at) desc nulls last`).orderBy("id");
  return query(ids ? latestFirst.where("id", "in", ids) : latestFirst);
}

// Feedback can arrive out of order. Resolve its Action by Source and
// position before counting failures, even when two servers share tool names.
function callsByServer(sourceId: Expression<SourceId>) {
  return db
    .selectFrom("source_records as feedback")
    .innerJoin("source_records as action", (join) =>
      join
        .onRef("action.source_id", "=", "feedback.source_id")
        .onRef("action.position", "=", "feedback.action_position"),
    )
    .where("feedback.source_id", "=", sourceId)
    .where("feedback.kind", "=", "feedback")
    .select([
      sql<string>`action.server`.as("server"),
      sql<number>`count(*)::int`.as("callCount"),
      sql<number>`count(*) filter (where feedback.status = 'failed')::int`.as("failedCallCount"),
      sql<number>`count(distinct action.tool)::int`.as("toolCount"),
    ])
    .groupBy("action.server")
    .orderBy("action.server");
}

function matchingSources(workspaceId: AuthorizedWorkspaceId, filter: Listing) {
  let catalog = catalogQuery(workspaceId).select([
    sql<number>`count(distinct turn)::int`.as("turnCount"),
    sql<string[]>`jsonb_agg(distinct kind order by kind)`.as("recordKinds"),
  ]);
  if (filter.server !== undefined)
    catalog = catalog.having(sql<boolean>`bool_or(server = ${filter.server})`);
  if (filter.from !== undefined)
    catalog = catalog.having(sql<boolean>`max(happened_at) >= ${filter.from}`);
  if (filter.to !== undefined)
    catalog = catalog.having(sql<boolean>`min(happened_at) <= ${filter.to}`);
  return catalog;
}

/** Every MCP server that a Source of the Workspace called, in the order a Source lists its own. */
export function recordedServers(workspaceId: AuthorizedWorkspaceId) {
  return query(
    db
      .selectFrom("workspace_sources")
      .innerJoin("source_records", "source_id", "id")
      .where("workspace_id", "=", workspaceId)
      .where("kind", "=", "action")
      .select(sql<string>`server`.as("server"))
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
