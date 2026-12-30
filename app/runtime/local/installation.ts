import { PgClient } from "@effect/sql-pg";
import { Effect, Layer } from "effect";
import { Migrator, SqlClient } from "effect/sql";
import { migrateDatabase } from "../../database/migrate.ts";
import { createDeveloperCredential, prepareDirectory } from "./credentials.ts";
import { environmentFor, variablesFor, type Environment } from "./environment.ts";
import { asApplication, hasCluster, openCluster } from "./postgres.ts";
import { clusterDirectory } from "./settings.ts";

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

const verifyEnvironment = Effect.fn(function* (dev: boolean) {
  const unidentified = `Cannot verify this database’s environment. Leave the existing directory intact. To start fresh, set ${variablesFor(dev).dataRoot} to a new directory.`;
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql<{
    mode: unknown;
  }>`select mode from friction_local.environment limit 2`.pipe(Effect.mapError(() => unidentified));
  const recorded = rows[0]?.mode;
  if (rows.length !== 1 || (recorded !== "installed" && recorded !== "development"))
    yield* Effect.fail(unidentified);
  if (recorded !== environmentFor(dev))
    yield* Effect.fail("This data directory belongs to a different environment.");
});

const startPostgres = (directory: string) =>
  openCluster(directory).pipe(
    Effect.mapError(
      ({ message }) =>
        `Cannot start PostgreSQL. Check the data directory and whether Friction is already running.\n\n${message.trim()}`,
    ),
  );

// Without a word, a long upgrade looks like Friction is stuck.
const explainWait = Effect.sync(() =>
  console.warn("Upgrading what Friction has saved. This can take a few minutes."),
).pipe(Effect.delay("2 seconds"));

const upgradeDatabase = Effect.raceFirst(
  migrateDatabase,
  Effect.andThen(explainWait, Effect.never),
);

const explainMigration = (error: Effect.Error<typeof migrateDatabase>) =>
  error instanceof Migrator.MigrationError && error.kind === "BadState"
    ? error.message
    : "Cannot migrate the Friction database. Check the data directory and its free disk space, then retry.";

const prepareDatabase = Effect.fn(function* (dev: boolean, initialized: boolean) {
  // An existing database without a recorded environment isn't ours to claim.
  if (initialized) yield* recordEnvironment(environmentFor(dev));
  yield* verifyEnvironment(dev);
  yield* Effect.mapError(initialized ? migrateDatabase : upgradeDatabase, explainMigration);
});

/**
 * Opens the database in a data directory. `files` is where this installation keeps what only it may
 * read. Its database lets in anyone who can reach the socket, so that counts too.
 */
export const openInstallation = Effect.fn(function* (dataRoot: string, dev: boolean) {
  const savedSecret = yield* prepareDirectory(dataRoot, dev);
  const cluster = clusterDirectory(dataRoot);
  // A saved credential belongs to its database. A new database cannot take that one's place.
  if (savedSecret && !hasCluster(cluster))
    return yield* Effect.fail(
      "Found developer.token but the database is missing. Restore the original postgres/ directory or select a fresh data directory.",
    );
  const { config, initialized, stopped } = yield* startPostgres(cluster);
  yield* Effect.provide(prepareDatabase(dev, initialized), PgClient.layer(config));
  const database = yield* Layer.build(PgClient.layer(asApplication(config)));

  const installation = { database, stopped, files: [dataRoot, config.host] };

  if (savedSecret) return { ...installation, secret: savedSecret };
  const secret = yield* createDeveloperCredential(dataRoot, dev);
  if (!initialized)
    yield* Effect.sync(() =>
      console.warn("Recovered the missing developer credential by creating a new developer.token."),
    );
  return { ...installation, secret };
});
