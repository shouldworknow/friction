# PostgreSQL for all storage

**In use** for application state and Records. Friction bundles PostgreSQL locally.

## Why

PostgreSQL served indexed Run timelines fastest. DuckDB attached to PostgreSQL passed all three queries back to it by default.

At one million narrow Records, retry analysis took 197 ms in PostgreSQL and 23 ms on Parquet. Exporting the Parquet snapshot took another 175 ms, so it pays off only when the same data is analyzed repeatedly.

## Agreed but not built

- Use separate interfaces for storing and querying Records, so each can change independently.
- Support existing PostgreSQL instances, and managed PostgreSQL when hosted.
- Store large artifacts such as screenshots on the local filesystem or S3-compatible storage.
- Support different retention policies for different kinds of Records.

## What would change this

Repeated analysis of the same data would justify Parquet snapshots with DuckDB. Show each snapshot's scope and freshness. Measure again with realistic payloads and concurrent writes first.
