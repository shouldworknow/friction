# 14. Isolate Workspaces with row-level security

**Status:** Accepted, 2026-12-24

## Context

A Workspace's Records can hold private code and conversations, and hosted Friction will serve many Workspaces. We chose shared tables over a database for each Workspace, or adding isolation only when hosting starts. Today each query has to filter by Workspace itself, so one missing filter could expose another Workspace's data. In a trial, removing row-level security exposed both test Workspaces, and Squawk didn't flag it.

## Decision

Keep Workspaces in one database and schema, and have PostgreSQL enforce the boundary with row-level security. Use the same model locally and when hosted. Application permission checks stay.

## Consequences

- This isn't built yet. Until it is, scope every query to the Workspace ID that the permission check returns.
- The application connects as the `postgres` superuser today, which bypasses these policies. It needs its own role, separate from the one that runs migrations. Each transaction has to say which Workspace it acts for.
- Test the boundary by trying to cross it. Checking migrations isn't enough.
