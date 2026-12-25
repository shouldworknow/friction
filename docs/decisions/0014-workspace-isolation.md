# 14. Isolate Workspaces with row-level security

**Status:** Accepted, 2026-12-24

## Context

A Workspace's Records can hold private code and conversations, and hosted Friction will serve many Workspaces. We chose shared tables over a database for each Workspace, or adding isolation only when hosting starts. Today each query has to filter by Workspace itself, so one missing filter could expose another Workspace's data. In a trial, removing row-level security exposed both test Workspaces, and Squawk didn't flag it.

## Decision

Keep Workspaces in one database and schema, and have PostgreSQL enforce the boundary with row-level security. Use the same model locally and when hosted. Application permission checks stay.

## Consequences

- The application needs its own role, separate from the one that runs migrations, because superusers and table owners bypass these policies. Each transaction has to say which Workspace it acts for.
- Workspace names and project links stay outside the boundary. Friction reads them to find the Workspace, before it has permission for one.
- PostgreSQL trusts the application to name the right Workspace. The policies catch a mistaken query, not code that can run any SQL it likes.
- Test the boundary by trying to cross it. Checking migrations isn't enough.
