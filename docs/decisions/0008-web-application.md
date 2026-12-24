# 8. Build the web application with TanStack and Redact

**Status:** Accepted, 2026-12-19

## Context

The application must stay fast with long Run timelines. With 50,000 cached Records, filtering one took a median 1.1 ms with TanStack Query and 5.7 ms with an indexed TanStack DB collection. This was in Redact, and React ranked them the same way. The test excluded network and drawing. Redact and React both passed server rendering, keyboard and hot reload checks with Base UI in Chrome.

## Decision

Use TanStack Start with server-side rendering, TanStack Query for server data, and Redact as the renderer with React as a fallback. Serve it from the same process as the MCP server.

## Consequences

- Both interfaces call the same operations.
- Components must keep working in Redact and React.
- Other browsers and screen readers are untested.
- Revisit TanStack DB for joins across views or coordinated optimistic edits.
