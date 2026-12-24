import { sql } from "kysely";
import { db, query } from "./query.ts";

export const identity = ["id", "type", "external_id as externalId"] as const;

export function summaries(workspaceId: string) {
  return db
    .selectFrom("workspace_sources")
    .innerJoin("source_records", "source_id", "id")
    .select(identity)
    .select(sql<number>`count(*)::int`.as("recordCount"))
    .where("workspace_id", "=", workspaceId)
    .groupBy("id");
}

// Codex timestamps are normalized to UTC ISO strings on import. Aggregate only
// the discovery metadata here, keeping conversation bodies out of the catalog.
function catalogQuery(workspaceId: string) {
  return summaries(workspaceId).select([
    sql<string | null>`min(record->>'timestamp')`.as("startedAt"),
    sql<string | null>`max(record->>'timestamp')`.as("endedAt"),
    sql<string[]>`coalesce(jsonb_agg(distinct record->>'server' order by record->>'server')
 filter (where record->>'kind' = 'action'), '[]'::jsonb)`.as("servers"),
  ]);
}

export function loadCatalog(workspaceId: string, id?: string) {
  const catalog = catalogQuery(workspaceId);
  if (id !== undefined) return query(catalog.where("id", "=", id));
  return query(catalog.orderBy(sql`max(record->>'timestamp') desc nulls last`).orderBy("id"));
}
