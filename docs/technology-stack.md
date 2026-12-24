# Technology stack

These choices describe how we plan to implement Friction’s [architecture](architecture.md). The [technical findings](technical-findings.md) explain the trade-offs behind them.

## Language and runtime

Use TypeScript throughout Friction and Node.js for the server, workers and local tooling.

Build the backend with [Effect](technical-findings.md#run-execution). Make dependencies, expected failures and resource lifetimes explicit. Prefer Effect-native libraries when they meet our needs, and use specialized libraries when they offer a clear advantage.

Use Effect Schema for shared contracts and runtime validation. Keep frontend code idiomatic TypeScript.

## Application interfaces

Serve the web application and MCP server from the same process. Use TanStack Start server functions for the web application and [Effect MCP](technical-findings.md#models-and-mcp) to expose operations to coding agents.

Keep both interfaces thin. Delegate business rules, authorization and application logic to shared Effect services.

Share input and output contracts by default. Adapt them when an interface benefits from a different representation.

## Web application

Build the web application with TanStack Start and server-side rendering enabled by default. Use Redact as the renderer, with React as a fallback.

Use [TanStack Query](technical-findings.md#web-application) for fetching, caching and updating server data.

Build the shared [design system](../foundations/design-system/README.md) with Base UI for behavior, Panda CSS for styling and Lucide for icons. Design components so that most feature development requires no CSS.

## Identity and access

Use embedded authentication with support for external identity providers through OAuth and OpenID Connect. Provide an implicit local identity and personal workspace so developers can use Friction without signing in.

Friction owns authorization. Workspaces define ownership and isolation boundaries. Use workspace-level roles with independently configurable project access.

Allow coding agents to act on behalf of developers with delegated permissions. Support independent service accounts for CI and autonomous processes later.

## Investigation execution

Use [Temporal](technical-findings.md#local-execution-and-recovery) for durable execution. Run workers in a separate process and use a transactional outbox to coordinate Workflow creation with PostgreSQL transactions.

Friction owns the agent loop. Use Effect AI for model interaction and the [official MCP TypeScript SDK](technical-findings.md#models-and-mcp) behind an Effect service for investigating MCP servers.

Only the prototype analyst in [`@friction/analysis`](../capabilities/analysis/analyze.ts) delegates its loop to Codex CLI. It analyzes Records from both saved and live Harbor Investigations. Friction prepares the inputs, limits execution, validates the result and renders the report.

Use Playwright for investigating web applications. Start with semantic interaction and capture screenshots as Records. Support visual interaction and Playwright MCP later.

## Data and Records

Use [PostgreSQL](technical-findings.md#record-storage) as the source of truth for application state and structured Records.

Define schemas with Drizzle, manage migrations with [Drizzle Kit](technical-findings.md#queries-and-migrations) and lint them with Squawk. Generate Kysely types from the migrated database. Use Kysely for query construction and Effect SQL for execution and transactions.

Store large artifacts such as screenshots and recordings behind a shared storage interface, backed by the local filesystem or S3-compatible object storage.

Redact sensitive data before persistence by default. Allow explicit exceptions for trusted environments and support different retention policies for different kinds of Records.

## Observability

Instrument Friction with OpenTelemetry. Keep credentials and raw Records out of operational telemetry.

Use structured terminal logs by default and provide [OpenObserve](technical-findings.md#evaluations-and-observability) on demand for local observability.

Prefer PostHog for hosted observability and experiment tracking.

## Distribution and deployment

Distribute Friction through npm, with support for `npx`. Target macOS and Linux on ARM64 and x64. Support standalone executables later.

Manage local services with an [Effect supervisor](technical-findings.md#local-execution-and-recovery). Pin native dependencies to each release, bundle PostgreSQL and download Temporal and OpenObserve on demand. Support existing PostgreSQL instances. Run browsers on the developer’s machine.

When using Friction locally, share one instance per repository across worktrees. Keep Investigation history and Records available across worktrees while isolating execution environments.

Deploy the application and workers separately on managed containers. Use managed PostgreSQL, Temporal, S3-compatible object storage and browser infrastructure.

## Development and verification

Manage the monorepo with pnpm workspaces. Use Vite+ for development, builds, formatting and linting. Create packages where they enforce meaningful boundaries.

The [development environment](development-environment.md) defines workspace organization and automated safeguards. The [development workflow](development-workflow.md#verification) defines when checks run and which results block integration.

Use Vitest for automated tests, Vitest Browser Mode for frontend behavior and Playwright for end-to-end testing. Develop and document components in Storybook, with automated accessibility and visual regression checks.

Use [Vitest and Effect for evaluations](technical-findings.md#evaluations-and-observability), starting with analysis quality. Keep evaluation criteria, results and CI decisions independent of experiment tracking.
