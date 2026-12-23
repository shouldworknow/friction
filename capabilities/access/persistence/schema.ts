import { pgTable, text, timestamp, unique, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";

export function defineWorkspaceGrants(
  workspaceId: AnyPgColumn<{ dataType: "string"; columnType: "PgUUID" }>,
) {
  return pgTable(
    "workspace_grants",
    {
      id: uuid().primaryKey(),
      workspaceId: uuid("workspace_id")
        .notNull()
        .references(() => workspaceId),
      client: text().notNull(),
      tokenHash: text("token_hash").notNull().unique(),
      grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
      lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    },
    (grant) => [unique().on(grant.workspaceId, grant.client)],
  );
}
