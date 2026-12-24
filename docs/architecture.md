# Architecture

How Friction is built today, and the design agreed for what comes next. The [glossary](glossary.md) defines the domain language, [codebase design](codebase.md) shows where a change belongs and the [decisions](#decisions) explain why.

## What exists today

One local Node.js process serves the CLI's API and an MCP server. It starts and stops its own PostgreSQL. A developer imports Codex sessions as Sources, and coding agents read their Records over MCP with the developer's permission.

Agent execution and analysis work only in the [Harbor example](../examples/harbor/README.md). It saves its Records to files, separately from the application's database. The analyst runs in Codex CLI.

There is no web application yet, only its [design system](design-system.md).

## Design rules

### Share one application core

Friction is a modular monolith organized around domain capabilities. Each capability owns its rules and data, and exposes operations that every interface calls. Interfaces stay thin: validation of domain rules, authorization and transactions belong in the operations.

Keep the domain model independent of interface frameworks, protocols, storage and execution infrastructure.

### Separate Record collection from analysis

An Investigation can draw on Records from agent exploration, production usage and other sources. Keep analysis independent of how they were collected.

Preserve the origin and Context of each Record. Keep Findings and Claims linked to their Evidence so developers can trace an interpretation back to the Records.

Mask sensitive data before saving Records.

### Separate agent execution from interface integrations

Keep the agent loop independent of individual Interfaces. Each integration lets the agent observe the System and perform Actions.

Preserve how each Interface presents Actions and communicates Feedback. Discovering what to do and understanding what happened are part of the Experience we're investigating.

When Friction blocks an Action, tell the agent and let it continue. Record the intervention separately from the System's Feedback.

## Decisions

| Decision                                                                          | Status                             |
| --------------------------------------------------------------------------------- | ---------------------------------- |
| [Effect for the backend](decisions/effect.md)                                     | In use                             |
| [Effect AI for models, two MCP libraries](decisions/models-and-mcp.md)            | In use                             |
| [PostgreSQL for all storage](decisions/postgresql.md)                             | In use                             |
| [Drizzle for schemas, Kysely for queries](decisions/database-queries.md)          | In use                             |
| [TanStack Start for the web application](decisions/web-application.md)            | Design system built, app not built |
| [Temporal for durable Investigations](decisions/running-investigations.md)        | Not built                          |
| [OpenTelemetry, OpenObserve and PostHog](decisions/observability.md)              | Not built                          |
| [One application for local and hosted use](decisions/deployment.md)               | Local only, from a checkout        |
| [Human authorization outside the agent's reach](decisions/merge-authorization.md) | Not enforced                       |

Each page records the choice, the evidence and what would change it. Trials used small, mostly synthetic workloads on Apple silicon, so their timings are only a guide. When a decision changes, update its status here and on its page.
