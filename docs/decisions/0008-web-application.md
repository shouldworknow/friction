# 8. Build the web application with TanStack and Redact

**Status:** Accepted, 2026-12-19. [Decision 20](0020-react-renderer.md) supersedes the renderer.

## Context

The application must stay fast with long Run timelines. With 50,000 cached Records, filtering one took a median 1.1 ms with TanStack Query and 5.7 ms with an indexed TanStack DB collection. Redact and React passed the same checks with Base UI in Chrome.

We want to try Redact out, and it keeps React's programming model. We also considered Solid. TanStack Start seems better than the alternatives in the long term, and its type safety is a benefit. We haven't compared them in a trial. We chose server-side rendering over a single-page app for faster first views.

## Decision

Use TanStack Start with server-side rendering, TanStack Query for server data, and Redact as the renderer with React as a fallback. Serve it from the same process as the MCP server.

## Consequences

- Both interfaces call the same operations.
- Redact is an experiment. Components must keep working in React so we can switch back. Redact can't interrupt a render, so check typing and filtering on large timelines.
- Other browsers and screen readers are untested.
- Revisit TanStack DB for joins across views or coordinated optimistic edits.
