# 11. Share one application between local and hosted use

**Status:** Accepted, 2026-12-19. [Decision 19](0019-browser-access.md) adds a second command to open the browser.

## Context

Developers should be able to run Friction on their own machine and use a hosted version. The local experience comes first, and a hosted version for public demos should follow soon.

## Decision

Use the same application core for both. They differ only in how infrastructure is provided and managed.

- **Local:** distribute through npm for macOS and Linux. Start with one command, without Docker or separately managed dependencies, and without signing in. Friction runs only while someone is using it. Bundle PostgreSQL and download other services on demand.
- **Hosted:** run the application and workers separately on managed containers and services.

Friction owns authorization in both, with Workspaces as the isolation boundary.

## Consequences

- A capability works the same way in both.
- How people sign in to the hosted version is still open.
- Friction has to supervise its own local services. An Effect supervisor avoids a separate process manager, but Process Compose would have handled shutdown order for us.
