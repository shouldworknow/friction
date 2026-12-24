import { expect, test } from "vite-plus/test";

import { rules } from "./handbook.ts";

const readme = (colors: string) => `# Design system

How it looks. See the [principles](../../docs/product/experience.md).

To build a screen, read the [colors](#colors).

## Colors

${colors}

## Writing

Use [glossary](../../docs/glossary.md) terms.

## Where a change belongs

Register recipes in the [preset](src/preset.ts).

## Visual details

Use \`brand/icon.svg\`.
`;

test("keeps the rules for anyone designing with it, as the artifact names things", () => {
  expect(rules(readme("Red is for errors.")))
    .toBe(`How it looks. See the [principles](experience.md).

## Colors

Red is for errors.

## Writing

Use [glossary](glossary.md) terms.

## Visual details

Use \`friction-icon.svg\`.
`);
});

test("stops when a section it shares is gone", () => {
  expect(() => rules(readme("").replace("## Colors", "## Palette"))).toThrow(/no "Colors"/u);
});

test("stops at a link that leads nowhere outside this repository", () => {
  expect(() => rules(readme("See the [preset](src/preset.ts)."))).toThrow(/src\/preset\.ts/u);
});
