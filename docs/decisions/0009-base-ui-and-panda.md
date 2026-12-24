# 9. Build components with Base UI and Panda CSS

**Status:** Accepted, 2026-12-19

## Context

Most features should need no CSS of their own. Base UI seemed the best fit for our design system. Panda CSS and CSS Modules both achieved that behind shared components. Panda also rejected a spacing token used as a color.

## Decision

Build the [design system](../design-system.md) with Base UI for behavior and Panda CSS for styling.

## Consequences

- Some styling mistakes fail at build time.
- Raw CSS variables escape Panda's checks, so keep them in the theme.
- Builds miss cascade problems. Tests need to check computed styles.
