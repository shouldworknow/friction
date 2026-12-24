# 4. Store everything in PostgreSQL

**Status:** Accepted, 2026-12-19

## Context

Friction stores application state and also analyzes large numbers of Records. PostgreSQL served indexed Run timelines fastest. DuckDB attached to it passed all three test queries back to PostgreSQL. At one million narrow Records, retry analysis took 197 ms in PostgreSQL and 23 ms on Parquet, but exporting the Parquet snapshot took 175 ms.

## Decision

Use PostgreSQL for both. Keep separate interfaces for storing and querying Records, so either can change alone.

## Consequences

- There is one database to run, back up and secure.
- Heavy repeated analysis is slower than it could be.
- Revisit when the same data is analyzed often enough to justify Parquet snapshots with DuckDB. Measure with realistic payloads and concurrent writes first.
