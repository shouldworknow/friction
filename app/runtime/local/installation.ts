import { PgClient } from "@effect/sql-pg";
import { Effect, Layer } from "effect";
import { Migrator, SqlClient } from "effect/sql";
import { migrateDatabase } from "../../database/migrate.ts";
import { createDeveloperCredential, prepareDirectory } from "./credentials.ts";
import { MissingCluster, openCluster } from "./postgres.ts";

// Only initialize identity after this launch ran initdb successfully. Older
// databases without this table must stay untouched.
const verifyEnvironment = Effect.fn(function* (dev: boolean, initialized: boolean) {
  const sql = yield* SqlClient.SqlClient;
  const mode = dev ? "development" : "installed";
  const variable = dev ? "FRICTION_DEV_DATA_DIR" : "FRICTION_DATA_DIR";
  const unidentified = `Cannot verify this database’s environment. Leave the existing directory intact. To start fresh, set ${variable} to a new directory.`;
  if (initialized) {
    yield* sql
      .withTransaction(
        Effect.gen(function* () {
          yield* sql`create schema friction_local`;
          yield* sql`create table friction_local.environment (
            singleton boolean primary key default true check (singleton),
            mode text not null check (mode in ('installed', 'development'))
          )`;
          yield* sql`insert into friction_local.environment (mode) values (${mode})`;
        }),
      )
      .pipe(Effect.mapError(() => "Cannot initialize the Friction database environment."));
  }
  const rows = yield* sql<{
    mode: unknown;
  }>`select mode from friction_local.environment limit 2`.pipe(Effect.mapError(() => unidentified));
  const stored = rows[0]?.mode;
  if (rows.length !== 1 || (stored !== "installed" && stored !== "development"))
    yield* Effect.fail(unidentified);
  if (stored !== mode)
    yield* Effect.fail("This data directory belongs to a different environment.");
});

export const openInstallation = Effect.fn(function* (directory: string, dev: boolean) {
  const existing = yield* prepareDirectory(directory, dev);
  const { config, initialized, stopped } = yield* openCluster(
    directory,
    existing ? "existing" : "createIfMissing",
  ).pipe(
    Effect.mapError((error) =>
      error instanceof MissingCluster
        ? "Found developer.token but the database is missing. Restore the original postgres/ directory or select a fresh data directory."
        : "Cannot start PostgreSQL. Check the data directory and whether Friction is already running.",
    ),
  );
  const database = yield* Layer.build(PgClient.layer(config));
  yield* Effect.provide(verifyEnvironment(dev, initialized), database);
  yield* Effect.provide(migrateDatabase, database).pipe(
    Effect.mapError((error) =>
      error instanceof Migrator.MigrationError && error.kind === "BadState"
        ? error.message
        : "Cannot migrate the Friction database. Check the data directory and retry.",
    ),
  );
  if (existing) return { database, stopped, secret: existing };
  const secret = yield* createDeveloperCredential(directory, dev);
  if (!initialized)
    yield* Effect.sync(() =>
      console.warn("Recovered the missing developer credential by creating a new developer.token."),
    );
  return { database, stopped, secret };
});
