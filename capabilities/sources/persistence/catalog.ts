import { sql } from "kysely";
import { db } from "./query.ts";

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
