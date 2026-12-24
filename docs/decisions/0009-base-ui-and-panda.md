# 9. Build components with Base UI and Panda CSS

**Status:** Accepted, 2026-12-19

## Context

Coding agents build most of the interface, so consistency matters more than styling freedom, and most features should need no CSS of their own. Base UI seemed the best fit for our own design system, ahead of React Aria and shadcn/ui. Tailwind leaves agents free to compose styles. Panda CSS and CSS Modules both kept CSS out of features. Panda also rejected a spacing token used as a color.

## Decision

Build the [design system](../../foundations/design-system/README.md) with Base UI for behavior and Panda CSS for styling.

## Consequences

- Some styling mistakes fail at build time, for about 8 KiB more compressed client code.
- Builds miss cascade problems. Tests need to check computed styles.
