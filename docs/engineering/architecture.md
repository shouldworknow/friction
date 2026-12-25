# Architecture

How Friction is built today, and the design agreed for what comes next. The [glossary](../glossary.md) defines the domain language, [codebase design](codebase.md) shows where a change belongs and the [decisions](../decisions/README.md) explain why.

## What exists today

One local Node.js process serves the CLI's API and an MCP server. It starts and stops its own PostgreSQL. A developer imports Codex sessions as Sources, and coding agents read their Records over MCP with the developer's permission.

Agent execution and analysis work only in the [Harbor example](../../examples/harbor/README.md). It saves its Records to files, separately from the application's database. The analyst runs in Codex CLI.

There is no web application yet, only its [design system](../../foundations/design-system/README.md).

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

## Agreed but not built

- **Durable Investigations** on [Temporal](../decisions/0006-temporal.md), with workers in a separate process and Records saved as a Run progresses.
- **Permission policies** for each environment, [checked before every Action](../decisions/0007-action-permissions.md).
- **Workspace isolation in PostgreSQL**, with [row-level security](../decisions/0014-workspace-isolation.md). Today it depends on each query.
- **Managed environments**, provisioned and cleaned up independently of the agent loop. Limit concurrency in each, because one Run can change what another encounters.
- **Scenarios in the repository or in Friction**, snapshotted when an Investigation starts.
- **The web application**, with [TanStack and Redact](../decisions/0008-web-application.md), and investigating other web applications with Playwright.
- **Observability** with [OpenTelemetry, OpenObserve and PostHog](../decisions/0010-observability.md).
- **Distribution and hosting**, from [one application](../decisions/0011-local-and-hosted.md). Local Friction will run only while a session is connected, sharing one instance across a repository's worktrees.
- **Large artifacts** such as screenshots in local files or S3-compatible storage, with retention policies for each kind of Record.
- **Repeated analysis of [original Records](../decisions/0016-original-records.md)** as Friction improves.
- **Use without [external AI providers](../decisions/0015-external-ai-providers.md)**, once the rest works.
- **Enforced [merge approval](../decisions/0012-merge-approval.md).** Today GitHub requires a pull request and passing checks, but no approval.

When you build one of these, move it to [what exists today](#what-exists-today).

## Built for today's needs

These choices are enough for what exists today. Change each one when its condition is met, and then remove it from this table.

| Today                                                                                       | Change it when                                              |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| A search across a Workspace reads its Records in the application, without a database index. | Searching a real Workspace takes over a second.             |
| Analysis and execution don't use Sources' Records or the layers other capabilities have.    | Investigations run in the application.                      |
| The CLI's server starts the import service.                                                 | Another interface needs to import, such as the web app.     |
| Sources accepts only Codex sessions, and its import permission is named after them.         | A second type of Source is added.                           |
| Import previews and the tracking of removed Sources live in the server's memory.            | More than one server shares a database.                     |
| A malformed tool call from an actor ends the Run.                                           | An actor makes one, or uses a model from a second provider. |
