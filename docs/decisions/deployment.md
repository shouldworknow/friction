# One application for local and hosted use

**Local only today.** Friction runs from a checkout with `vp run friction serve`, in the foreground, until you stop it.

## Agreed design

**Local**

- Distribute through npm, with support for `npx`, on macOS and Linux for ARM64 and x64.
- Start with one command, without Docker or separately managed dependencies.
- Run while at least one session is connected, then shut down. Resume pending Investigations on the next start.
- Share one instance per repository across worktrees, and isolate execution environments.
- Bundle PostgreSQL. Download Temporal and OpenObserve on demand.

**Hosted**

- Use the same application core. Deploy the application and workers separately on managed containers, with managed PostgreSQL, Temporal, object storage and browsers.
- Run Investigations independently of user sessions.

**Identity**

- Let developers use Friction locally without signing in.
- When hosted, embed authentication and support external providers through OAuth and OpenID Connect.
- Friction owns authorization. Workspaces are the isolation boundary, with workspace roles and separate project access.
- Coding agents act for a developer with delegated permissions. Service accounts for CI come later.

## Why

The local developer experience comes first. Sharing one core means the two deployments differ only in how infrastructure is provided and managed. We haven't tested the hosted design.
