# 6. Run Investigations on Temporal

**Status:** Accepted, 2026-12-19

## Context

Investigations run in the background and must survive interruptions. We chose Temporal over DBOS and similar tools, without recording why. In trials, a Temporal Workflow waiting for approval survived restarts of its worker, the server and PostgreSQL. A unique key prevented a duplicate write after a worker was lost. Starting a local cluster and finishing a first Workflow took a median 2.64 seconds, and the idle server and worker used about 348 MiB. The recovery trial used simulated Runs.

## Decision

Coordinate Investigations with Temporal, locally and when hosted. Each Investigation is a Workflow and each Run a child Workflow. The agent loop is one Activity without automatic retries. Friction's own state stays in PostgreSQL, and a transactional outbox starts Workflows.

When infrastructure interrupts a Run, keep its Records and continue with a new Run. Replace it automatically only when that is safe, because the first may have changed the System.

## Consequences

- Interrupted Investigations can resume without losing Records.
- Local Friction has another service to manage. Start it on demand, so reading Findings never needs it.
- Shutdown order matters: drain workers, stop Temporal, then PostgreSQL. In a trial, a wrong order passed every cleanup check.
- Forced termination leaves child processes behind. Verify ownership before cleaning them up.
