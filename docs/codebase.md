# Codebase design

Use these package boundaries when adding to Friction’s [modular monolith](architecture.md#share-one-application-core). A package declares its public entry points in `package.json`. Use relative imports inside it and public entry points across packages, including for types and tests.

## Where a change belongs

| Location          | Responsibility                                                                 | May depend on                            |
| ----------------- | ------------------------------------------------------------------------------ | ---------------------------------------- |
| `app/`            | Start the application, assemble services and connect interfaces to operations. | Interfaces, capabilities and foundations |
| `interfaces/*/`   | Translate a protocol or user interaction into operations.                      | Capabilities and foundations             |
| `capabilities/*/` | Own a domain capability and its data.                                          | Other capabilities and foundations       |
| `foundations/*/`  | Provide shared technical libraries.                                            | Other foundations                        |

Keep repository tooling in `tools/` and infrastructure as code in `infrastructure/`. See [workspace organization](development-environment.md#workspace-organization) for examples and evaluations.

## Capability entry points

Expose operations through `index.ts`. Add entry points only when another package needs them.

| Export      | Implementation             | Use                                                                                                                 |
| ----------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `./core`    | `core/`                    | Pure domain rules and types. Follow the [domain import restrictions](development-environment.md#module-boundaries). |
| `./ai`      | `ai/`                      | Agent tools consumed by interfaces or application assembly.                                                         |
| `./web`     | `web/`                     | Web features that call operations.                                                                                  |
| `./schema`  | `persistence/schema.ts`    | Table definitions assembled by `app/database/`.                                                                     |
| `./testing` | `testing.ts` or `testing/` | Fixtures and helpers for tests.                                                                                     |

Operations coordinate work across persistence and external integrations. Keep those implementations private. For example, an agent tool calls the same operation as a CLI command. The operation handles authorization and owns the transaction.

Some collaborators need narrower access. Only application assembly can choose credential verification through Access’s `./assembly`. Only Ingestion can submit reviewed imports through Sources’ `./changes`. Sources can lock a Workspace and Workspaces can lock Access grants through their respective `./locks` entry points. Keep these operations out of the general package exports, including indirect re-exports.

Use `tests/` for behavior tests. See [working across module boundaries](development.md#work-across-module-boundaries) for the diagnostic commands and [the boundary policies](../boundaries.config.ts) for exact import rules.
