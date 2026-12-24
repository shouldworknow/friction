# Drizzle for schemas, Kysely for queries

**In use.** Drizzle defines schemas, Drizzle Kit generates migrations and Squawk lints them. Kysely builds queries with types generated from the migrated database. Effect SQL runs them and manages transactions.

## Why

- Kysely caught five of six injected mistakes that raw Effect SQL accepted. Both missed a wrongly typed aggregate.
- Kysely combined dynamic filters correctly. In Drizzle, the second filter replaced the first.
- Effect SQL released its connection when a blocked write was cancelled. A conventional adapter needed explicit cancellation.
- Drizzle Kit caught diverging snapshots and kept one migration history.

## Consequences

- Cast or decode aggregates, and check generated types against the migrated database.
- Keep the Kysely bridge private. It bypasses Kysely's result processing, so test bound parameters against PostgreSQL.
- An insert of 10,000 rows with seven parameters each exceeds PostgreSQL's parameter limit. Batch it or use a JSONB insert.
- Drizzle Kit 0.31.11 exits successfully without writing a migration when a rename needs interactive input. Check its output.
- No migration tool we tried noticed a missing backfill. Test fresh installs and upgrades with existing data.
- A direct rename breaks older workers. Stage the change when versions overlap.
- Squawk missed a loss of Workspace isolation. If we adopt row-level security, test it with the application role, no Workspace context and overlapping IDs.
