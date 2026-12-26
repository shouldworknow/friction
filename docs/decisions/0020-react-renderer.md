# 20. Render the web application with React

**Status:** Accepted, 2026-12-26. Supersedes the renderer in [decision 8](0008-web-application.md).

## Context

Decision 8 tried Redact, with React as a fallback, and asked us to check it on large timelines. In a session with 3,000 lines, opening the next Record took 441 to 651 ms with Redact and 44 to 121 ms with React, in Chromium on Linux. Redact copies the whole page's tree at every navigation, so its cost grows with the session. React adds 48 kB of compressed script, which hardly matters from a local server.

## Decision

Render with React.

## Consequences

- The application runs the renderer that the design system's tests use.
- Its first view of a long session takes longer: 1.1 s rather than 0.8 s for 3,000 lines, in one run of each.
- Reconsider Redact if the hosted version needs a smaller script and navigation no longer slows with the page.
