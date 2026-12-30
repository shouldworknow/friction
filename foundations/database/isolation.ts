import { sql, type SQL } from "drizzle-orm";
import { pgPolicy, pgRole } from "drizzle-orm/pg-core";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";

export const applicationRole = pgRole("friction_app").existing();

// Reading an unset setting fails, so a statement that names no Workspace can't pass for an empty one.
export const actingWorkspace = sql`(select current_setting('friction.workspace_id')::uuid)`;

/** `savable` says which rows can be saved, unless that's every row that belongs to the Workspace. */
export function workspacePolicy(belongs: SQL, savable?: SQL) {
  return pgPolicy("workspace", {
    to: applicationRole,
    using: belongs,
    ...(savable && { withCheck: savable }),
  });
}

// The setting ends with the transaction, so a pooled connection can't carry it to the next one.
export const actFor = Effect.fn(function* (workspaceId: string) {
  const client = yield* SqlClient.SqlClient;
  yield* client`select set_config('friction.workspace_id', ${workspaceId}, true)`;
});
