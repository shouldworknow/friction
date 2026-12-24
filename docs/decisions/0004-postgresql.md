# 4. Store everything in PostgreSQL

**Status:** Accepted, 2026-12-19

## Context

Friction stores application state and also analyzes large numbers of Records. We wanted the same database locally and when hosted. SQLite allows one writer at a time. PGlite made concurrent transactions wait for each other. In a comparison with DuckDB, PostgreSQL served indexed Run timelines fastest. At one million Records, retry analysis took 197 ms in PostgreSQL and 23 ms on Parquet, plus 175 ms to export the snapshot.

## Decision

Use PostgreSQL for both, bundled with local Friction. Keep separate interfaces for storing and querying Records, so either can change alone.

## Consequences

- There is one database to run, back up and secure. Bundling it adds about 133 MB to the download, and local upgrades become our job.
- Revisit when the same data is analyzed often enough to justify Parquet snapshots with DuckDB. Measure with realistic payloads and concurrent writes first.
