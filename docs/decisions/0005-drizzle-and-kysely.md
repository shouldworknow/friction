# 5. Define schemas with Drizzle and query with Kysely

**Status:** Accepted, 2026-12-19

## Context

Coding agents write our queries and migrations, so we wanted mistakes caught early and migrations generated rather than written by hand. Kysely caught five of six injected mistakes that raw Effect SQL accepted. Both missed a wrongly typed aggregate. Drizzle let a second filter silently replace the first. Drizzle Kit, pgschema and pg-delta all missed a necessary backfill.

## Decision

Define schemas with Drizzle, generate migrations with Drizzle Kit and lint them with Squawk. Build queries with Kysely, using types generated from the migrated database. Run them through Effect SQL.

## Consequences

- Most query mistakes fail at compile time. Aggregates still need a cast or decode, and the generated types must match the migrated database.
- The bridge between Kysely and Effect SQL bypasses Kysely's result processing. Keep it private and test bound parameters against PostgreSQL.
- An insert of 10,000 rows with seven parameters each exceeds the parameter limit. Batch it or insert JSONB.
- No tool replaces testing upgrades with existing data. Drizzle Kit 0.31.11 also exits successfully without writing a migration when a rename needs input.
- A direct rename breaks older workers. Squawk missed a loss of Workspace isolation, so test isolation directly.
