import { withTestPermissions } from "@friction/access/testing";
import { PgClient } from "@effect/sql-pg";
import { Effect, type Scope } from "effect";
import type { SqlClient } from "effect/sql";
import { migrateDatabase } from "../database/migrate.ts";
import { asApplication, postgres } from "../runtime/local/postgres.ts";

export const migratedDatabase = Effect.fn(function* (directory: string) {
  const config = yield* postgres(directory);
  yield* Effect.provide(migrateDatabase, PgClient.layer(config));
  return PgClient.layer(asApplication(config));
});

const runScoped = <A, E>(operation: Effect.Effect<A, E, Scope.Scope>) =>
  Effect.runPromise(Effect.scoped(operation));

export function run<A, E>(directory: string, operation: Effect.Effect<A, E, SqlClient.SqlClient>) {
  return runScoped(
    Effect.flatMap(migratedDatabase(directory), (database) =>
      Effect.provide(withTestPermissions(operation), database),
    ),
  );
}

/** Runs as the role that owns the tables, which row-level security doesn't restrict. */
export function runAsOwner<A, E>(
  directory: string,
  operation: Effect.Effect<A, E, SqlClient.SqlClient>,
  migrations = migrateDatabase,
) {
  return runScoped(
    Effect.flatMap(postgres(directory), (config) =>
      Effect.provide(
        Effect.andThen(migrations, withTestPermissions(operation)),
        PgClient.layer(config),
      ),
    ),
  );
}
