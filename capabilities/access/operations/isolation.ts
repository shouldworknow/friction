import { actFor } from "@friction/database/isolation";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import type { AuthorizedWorkspaceId } from "../core/authorized-workspace.ts";

/** Runs a transaction in which PostgreSQL allows only this Workspace's data. */
export const inWorkspace = Effect.fn(function* <A, E, R>(
  workspaceId: AuthorizedWorkspaceId,
  operation: Effect.Effect<A, E, R>,
) {
  const client = yield* SqlClient.SqlClient;
  return yield* client.withTransaction(Effect.andThen(actFor(workspaceId), operation));
});

/** Like `inWorkspace`, but every statement reads the same snapshot and none can write. */
export const readingWorkspace = Effect.fn(function* <A, E, R>(
  workspaceId: AuthorizedWorkspaceId,
  operation: Effect.Effect<A, E, R>,
) {
  const client = yield* SqlClient.SqlClient;
  return yield* client.withTransaction(
    Effect.gen(function* () {
      // PostgreSQL accepts this only before the transaction's first query.
      yield* client`set transaction isolation level repeatable read, read only`;
      yield* actFor(workspaceId);
      return yield* operation;
    }),
  );
});
