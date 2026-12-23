import { fileURLToPath } from "node:url";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { Effect } from "effect";
import { Migrator, SqlClient } from "effect/sql";

type History = { table: string; journal: string };

export function migrate({ table, journal }: History, through?: number) {
  // Drizzle reads meta/_journal.json and the SQL files one directory above it.
  const migrationsFolder = fileURLToPath(new URL("../", journal));
  return Migrator.make({})({
    table,
    loader: Effect.gen(function* () {
      const client = yield* SqlClient.SqlClient;
      const migrations = readMigrationFiles({ migrationsFolder });
      return migrations
        .slice(0, through)
        .map(({ sql, hash }, index): Migrator.ResolvedMigration => [
          index + 1,
          hash,
          Effect.succeed(
            Effect.forEach(sql, (statement) => client.unsafe(statement), { discard: true }),
          ),
        ]);
    }),
  });
}
