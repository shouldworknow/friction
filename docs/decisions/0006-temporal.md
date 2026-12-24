# 6. Run Investigations on Temporal

**Status:** Accepted, 2026-12-19

## Context

Investigations run in the background, launch Runs in parallel, wait for approvals and must survive interruptions. We preferred Temporal, a dedicated workflow engine, over DBOS and job queues such as pg-boss, which need only PostgreSQL. We didn't try those. In trials, a Temporal Workflow waiting for approval survived restarts of its worker, the server and PostgreSQL. A unique key prevented a duplicate write after a worker was lost. The idle server and worker used about 348 MiB.

## Decision

Coordinate Investigations with Temporal, locally and when hosted. Each Investigation is a Workflow and each Run a child Workflow. The agent loop is one Activity without automatic retries. Friction's own state stays in PostgreSQL, and a transactional outbox starts Workflows.

When infrastructure interrupts a Run, keep its Records and continue with a new Run. Resuming the same one could change the Experience. Replace it automatically only when that is safe, because the first may have changed the System.

## Consequences

- Interrupted Investigations can resume without losing Records.
- Local Friction has another service to manage. Start it on demand, so reading Findings never needs it. Revisit a simpler local setup if the overhead becomes a problem.
- Shutdown order matters: drain workers, stop Temporal, then PostgreSQL.
- Forced termination leaves child processes behind. Verify ownership before cleaning them up.
