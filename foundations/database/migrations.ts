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
      const migrations = readMigrationFiles({ migrationsFolder }).slice(0, through);

      // Effect holds the ledger lock here, but skips applied migrations by ID alone.
      const applied = yield* client<{ migration_id: number; name: string }>`
        SELECT migration_id, name FROM ${client(table)} ORDER BY migration_id
      `.withoutTransform.pipe(
        Effect.mapError(
          (cause) =>
            new Migrator.MigrationError({
              kind: "Failed",
              message: "Cannot read the database migration history.",
              cause,
            }),
        ),
      );
      for (const [index, row] of applied.entries()) {
        if (row.migration_id !== index + 1 || row.name !== migrations[index]?.hash) {
          return yield* new Migrator.MigrationError({
            kind: "BadState",
            message: `Database history differs at migration ${index + 1}. Use a matching version of Friction or a separate database.`,
          });
        }
      }

      return migrations.map(({ sql, hash }, index): Migrator.ResolvedMigration => [
        index + 1,
        hash,
        Effect.succeed(
          Effect.forEach(sql, (statement) => client.unsafe(statement), { discard: true }),
        ),
      ]);
    }),
  });
}
