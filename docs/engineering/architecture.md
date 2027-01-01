# Architecture

How Friction is built today, and the design agreed for what comes next. The [glossary](../glossary.md) defines the domain language, [codebase design](codebase.md) shows where a change belongs and the [decisions](../decisions/README.md) explain why.

## What exists today

One local Node.js process serves the web application, the CLI's API and an MCP server. It starts and stops its own PostgreSQL. A developer imports Codex and Claude Code sessions as Sources, and coding agents read their Records over MCP with the developer's permission. PostgreSQL keeps Workspaces apart with [row-level security](../decisions/0014-workspace-isolation.md).

Agent execution works only in the [Harbor example](../../examples/harbor/README.md). It saves its Records to files, separately from the application's database.

The analyst runs in [Codex CLI or Claude Code](../decisions/0018-coding-agent-analysts.md). It analyzes Harbor's Runs. With the CLI's `analyze` it also analyzes the Sources of a Workspace, or the ones a developer names. The server runs it with the developer's own sign-in, and asks it to stop when the CLI stops waiting. Friction checks that every Claim cites Records the analyst was given.

[Investigations](../../capabilities/investigations/operations/investigate.ts) saves each Analysis of a Workspace's Sources with the question, the Sources it examined and how it ended. Findings [outlive the Sources they cite](../decisions/0021-saved-investigations.md). A [Comparison](../decisions/0022-comparing-sources.md) is an Investigation that checks what a Change did to a Finding.

In the web application, built with [TanStack](../decisions/0008-web-application.md) and [React](../decisions/0020-react-renderer.md), a developer imports sessions, follows what happened in each, starts an Investigation and reads its Findings beside the Records they cite. Its pages arrange the components of the [design system](../../foundations/design-system/README.md). `friction open` [lets a browser in](../decisions/0019-browser-access.md) with a link that works once.

The pages call the server for data. Keep operations out of [their code](../../interfaces/web/src/), because identities live in the server's memory, out of reach of code bundled with the pages: the pages [ask for what they need](../../interfaces/web/contract.ts), and the server hands it to each request.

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
- **Managed environments**, provisioned and cleaned up independently of the agent loop. Limit concurrency in each, because one Run can change what another encounters.
- **Scenarios in the repository or in Friction**, snapshotted when an Investigation starts.
- **The rest of the model in the web application**, and investigating other web applications with Playwright.
- **Observability** with [OpenTelemetry, OpenObserve and PostHog](../decisions/0010-observability.md).
- **Distribution and hosting**, from [one application](../decisions/0011-local-and-hosted.md). Local Friction will run only while a session is connected, sharing one instance across a repository's worktrees.
- **Large artifacts** such as screenshots in local files or S3-compatible storage, with retention policies for each kind of Record.
- **Repeated analysis of [original Records](../decisions/0016-original-records.md)** as Friction improves.
- **Use without [external AI providers](../decisions/0015-external-ai-providers.md)**, once the rest works.
- **Enforced [merge approval](../decisions/0012-merge-approval.md).** Today GitHub requires a pull request and passing checks, but no approval.

When you build one of these, move it to [what exists today](#what-exists-today).
