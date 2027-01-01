# Decisions

Each page is a lightweight ADR: one decision that would be expensive to reverse or tempting to reopen.

- **Status:** proposed, accepted or superseded, with a date.
- **Context:** the problem, the options and the evidence.
- **Decision:** what we chose.
- **Consequences:** what gets easier, what gets harder and what would make us revisit it.

Keep each section to a few sentences. Don't rewrite an accepted decision. Add a new one that supersedes it and link the two. The [architecture](../engineering/architecture.md) says what is built.

Decisions 1 to 12 and 17 were made before the repository existed, and their date is when they entered it. The trials used small, mostly synthetic workloads on Apple silicon.

1. [Build the backend with Effect](0001-effect-backend.md)
2. [Call models through Effect AI](0002-effect-ai-models.md)
3. [Use the MCP SDK as a client and Effect MCP as a server](0003-mcp-libraries.md)
4. [Store everything in PostgreSQL](0004-postgresql.md)
5. [Define schemas with Drizzle and query with Kysely](0005-drizzle-and-kysely.md)
6. [Run Investigations on Temporal](0006-temporal.md)
7. [Check permissions before each Action](0007-action-permissions.md)
8. [Build the web application with TanStack and Redact](0008-web-application.md)
9. [Build components with Base UI and Panda CSS](0009-base-ui-and-panda.md)
10. [Observe with OpenObserve locally and PostHog when hosted](0010-observability.md)
11. [Share one application between local and hosted use](0011-local-and-hosted.md)
12. [Keep merge approval outside the agent's reach](0012-merge-approval.md)
13. [Run the prototype analyst in Codex CLI](0013-codex-analyst.md)
14. [Isolate Workspaces with row-level security](0014-workspace-isolation.md)
15. [Work without external AI providers later](0015-external-ai-providers.md)
16. [Keep original Records so we can analyze them again](0016-original-records.md)
17. [License Friction under Apache 2.0](0017-apache-license.md)
18. [Run the analyst in Codex CLI or Claude Code](0018-coding-agent-analysts.md)
19. [Let a browser in with a link that works once](0019-browser-access.md)
20. [Render the web application with React](0020-react-renderer.md)
21. [Keep Findings when their Sources are removed](0021-saved-investigations.md)
22. [Check a Change against later Sources](0022-comparing-sources.md)
23. [Check permissions where the work happens](0023-permissions-in-operations.md)
