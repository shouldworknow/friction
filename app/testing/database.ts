import { withTestPermissions } from "@friction/access/testing";
import { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import type { SqlClient } from "effect/sql";
import { migrateDatabase } from "../database/migrate.ts";
import { postgres } from "../runtime/local/postgres.ts";

export function run<A, E>(
  directory: string,
  operation: Effect.Effect<A, E, SqlClient.SqlClient>,
  migrations = migrateDatabase,
) {
  return Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const config = yield* postgres(directory);
        return yield* Effect.provide(
          Effect.andThen(migrations, withTestPermissions(operation)),
          PgClient.layer(config),
        );
      }),
    ),
  );
}
