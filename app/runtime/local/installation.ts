import { PgClient } from "@effect/sql-pg";
import { Effect, Layer } from "effect";
import { Migrator, SqlClient } from "effect/sql";
import { migrateDatabase } from "../../database/migrate.ts";
import { createDeveloperCredential, prepareDirectory } from "./credentials.ts";
import { environmentFor, type Environment } from "./environment.ts";
import { asApplication, hasCluster, openCluster } from "./postgres.ts";

const recordEnvironment = Effect.fn(
  function* (environment: Environment) {
    const sql = yield* SqlClient.SqlClient;
    yield* sql.withTransaction(
      Effect.gen(function* () {
        yield* sql`create schema friction_local`;
        yield* sql`create table friction_local.environment (
          singleton boolean primary key default true check (singleton),
          mode text not null check (mode in ('installed', 'development'))
        )`;
        yield* sql`insert into friction_local.environment (mode) values (${environment})`;
      }),
    );
  },
  Effect.mapError(() => "Cannot initialize the Friction database environment."),
);

const directoryVariables = {
  installed: "FRICTION_DATA_DIR",
  development: "FRICTION_DEV_DATA_DIR",
};

const verifyEnvironment = Effect.fn(function* (expected: Environment) {
  const unidentified = `Cannot verify this database’s environment. Leave the existing directory intact. To start fresh, set ${directoryVariables[expected]} to a new directory.`;
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql<{
    mode: unknown;
  }>`select mode from friction_local.environment limit 2`.pipe(Effect.mapError(() => unidentified));
  const recorded = rows[0]?.mode;
  if (rows.length !== 1 || (recorded !== "installed" && recorded !== "development"))
    yield* Effect.fail(unidentified);
  if (recorded !== expected)
    yield* Effect.fail("This data directory belongs to a different environment.");
});

const startPostgres = (directory: string) =>
  openCluster(directory).pipe(
    Effect.mapError(
      ({ message }) =>
        `Cannot start PostgreSQL. Check the data directory and whether Friction is already running.\n\n${message.trim()}`,
    ),
  );

const migrate = migrateDatabase.pipe(
  Effect.mapError((error) =>
    error instanceof Migrator.MigrationError && error.kind === "BadState"
      ? error.message
      : "Cannot migrate the Friction database. Check the data directory and retry.",
  ),
);

const prepareDatabase = Effect.fn(function* (environment: Environment, initialized: boolean) {
  // An existing database without a recorded environment isn't ours to claim.
  if (initialized) yield* recordEnvironment(environment);
  yield* verifyEnvironment(environment);
  yield* migrate;
});

export const openInstallation = Effect.fn(function* (directory: string, dev: boolean) {
  const environment = environmentFor(dev);
  const savedSecret = yield* prepareDirectory(directory, dev);
  // A saved credential belongs to its database. A new database cannot take that one's place.
  if (savedSecret && !hasCluster(directory))
    return yield* Effect.fail(
      "Found developer.token but the database is missing. Restore the original postgres/ directory or select a fresh data directory.",
    );
  const { config, initialized, stopped } = yield* startPostgres(directory);
  yield* Effect.provide(prepareDatabase(environment, initialized), PgClient.layer(config));
  const database = yield* Layer.build(PgClient.layer(asApplication(config)));

  if (savedSecret) return { database, stopped, secret: savedSecret };
  const secret = yield* createDeveloperCredential(directory, dev);
  if (!initialized)
    yield* Effect.sync(() =>
      console.warn("Recovered the missing developer credential by creating a new developer.token."),
    );
  return { database, stopped, secret };
});
