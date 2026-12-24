# TanStack Start for the web application

**The app is not built.** Its [design system](../design-system.md) is, using React, Base UI, Panda CSS and Lucide.

## Agreed design

- Use TanStack Start with server-side rendering, served from the same process as the MCP server.
- Use TanStack Query for server data.
- Render with Redact and keep React as a fallback.

## Why

- With 50,000 cached Records, filtering the timeline took a median 1.1 ms with TanStack Query and 5.7 ms with an indexed TanStack DB collection in Redact. React ranked them the same way. The test excluded network and drawing.
- Panda CSS and CSS Modules both kept feature code free of CSS. Panda also rejected a spacing token used as a color. Raw CSS variables escape its checks, so keep them in the theme.
- Redact and React both passed server rendering, keyboard and hot reload checks with Base UI in Chrome. Other browsers and screen readers are untested.
- Computed style checks caught cascade problems that builds missed.

## What would change this

Joins across views or coordinated optimistic edits would justify another look at TanStack DB.
