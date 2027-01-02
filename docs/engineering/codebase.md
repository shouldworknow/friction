# Codebase design

Use these package boundaries when adding to Friction’s [modular monolith](architecture.md#share-one-application-core). A package declares its public entry points in `package.json`. Use relative imports inside it and public entry points across packages, including for types and tests.

## Where a change belongs

| Location          | Responsibility                                                                 | May depend on                            |
| ----------------- | ------------------------------------------------------------------------------ | ---------------------------------------- |
| `app/`            | Start the application, assemble services and connect interfaces to operations. | Interfaces, capabilities and foundations |
| `interfaces/*/`   | Translate a protocol or user interaction into operations.                      | Capabilities and foundations             |
| `capabilities/*/` | Own a domain capability and its data.                                          | Other capabilities and foundations       |
| `foundations/*/`  | Provide shared technical libraries.                                            | Other foundations                        |

Keep repository tooling in `tools/` and infrastructure as code in `infrastructure/`. Neither the application nor its capabilities depend on `examples/` or `evals/`.

- **`examples/`** is organized by System. Each example keeps its implementation, Scenarios, saved Records together.
- **`evals/`** is organized by what we assess. It holds criteria, reference judgments and regression cases. Keep these out of the inputs to the agents being evaluated.

Start with one package per capability, and let one capability own each domain concept. Split a package only when dependencies, runtime constraints or build performance justify it.

Group files by subject rather than by kind. Keep a test beside the file it tests, and use `tests/` for behavior that spans several files.

## Capability entry points

Expose operations through `index.ts`. Add entry points only when another package needs them.

| Export      | Implementation             | Use                                                             |
| ----------- | -------------------------- | --------------------------------------------------------------- |
| `./core`    | `core/`                    | Pure domain rules and types. No orchestration, services or I/O. |
| `./ai`      | `ai/`                      | Agent tools consumed by interfaces or application assembly.     |
| `./web`     | `web/`                     | Web features that call operations.                              |
| `./schema`  | `persistence/schema.ts`    | Table definitions assembled by `app/database/`.                 |
| `./testing` | `testing.ts` or `testing/` | Fixtures and helpers for tests.                                 |

Operations coordinate work across persistence and external integrations. Keep those implementations private.

Some collaborators need narrower access. Only application assembly can choose credential verification, or act for the developer in a browser it let in, through Access’s `./assembly`. Only Ingestion can submit reviewed imports through Sources’ `./changes`. Only Investigations can remove a Source, through Sources’ `./removal`, because Findings may cite it. Sources can lock a Workspace through Workspaces’ `./locks` entry point, and Workspaces can lock Access grants through Access’s `./locks` entry point. Only evaluations can run a coding agent themselves, through Analysis’s `./coding-agents`. Keep these operations out of the general package exports, including indirect re-exports.

See [working across module boundaries](development.md#work-across-module-boundaries) for the diagnostic commands and [the boundary policies](../../boundaries.config.ts) for exact import rules.

## Expected failures

Give each failure a caller might handle its own tagged error, as [Sources does](../../capabilities/sources/core/errors.ts). Then the compiler points out every interface that doesn't handle a new one. Interfaces choose the words, because a developer at the CLI and an agent using MCP need different advice.

A cause can quote private Records. Leave it out of errors that reach an interface.

An interface logs every other failure with [`logUnexpected`](../../foundations/diagnostics/index.ts), which names the operation and the kind of error but leaves out its message.

## Workspace data and access

[Access](../../capabilities/access/operations/access.ts) authenticates the caller and issues an identity that works only during the request. Interfaces pass it to an operation, which [checks what the caller may do](../decisions/0023-permissions-in-operations.md) before it reads or writes data. Add a new action to the [policy](../../capabilities/access/core/policy.ts). Pass the Workspace ID returned by that check to [`inWorkspace` or `readingWorkspace`](../../capabilities/access/operations/isolation.ts), which open a transaction where PostgreSQL allows only that Workspace's data. Use the same ID to scope queries. Type a table's Workspace column as `AuthorizedWorkspaceId`, as [Sources does](../../capabilities/sources/persistence/query.ts), so that no other ID compiles.

[Ingestion](../../capabilities/ingestion/README.md) reads one selected Codex or Claude Code session after checking developer access. It prepares masked Records for review and keeps the preview in memory until confirmation, cancellation or expiry.

[Sources](../../capabilities/sources/operations/changes.ts) previews an import against the selected Workspace, its active grants and the saved history. Confirmation rechecks all three under lock. If any differ, ask for a new preview. An import can append Records to a matching history. It cannot replace earlier evidence.

For table ownership, migrations and generated types, see [changing a database schema](development.md#change-a-database-schema).

Run one Friction server per local database. A preview for a new Source tracks its absence in the server process. If another server imported and then removed that Source, the first server could still accept the original preview. Supporting multiple writers would require sharing this state.
