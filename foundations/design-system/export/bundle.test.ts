import { expect, test } from "vite-plus/test";

import { componentStyles, namedParts, script } from "./bundle.ts";

test("names a compound component's parts after it", () => {
  const types = `/** \`Root\` says how. */
declare function Root$1(props: TableRootProps): ReactElement;
export declare const Table: {
  Root: typeof Root$1;
};
`;
  expect(namedParts(types)).toBe(`/** \`Root\` says how. */
declare function TableRoot(props: TableRootProps): ReactElement;
export declare const Table: {
  Root: typeof TableRoot;
};
`);
});

test("takes the tokens' values from the tokens, and keeps the rest", () => {
  const css = `:root {
    --colors-text-muted: gray;
    --spacing-switch-inset: calc(1px + 2px);
    --fonts-sans: IBM Plex Sans;
    color: var(--colors-text-muted);
}`;
  const styles = componentStyles(css, new Set(["text-muted"]));
  expect(styles).not.toContain("--text-muted:");
  expect(styles).toContain("--spacing-switch-inset: calc(1px + 2px);");
  expect(styles).toContain("--fonts-sans: var(--font-sans);");
  expect(styles).toContain("color: var(--text-muted);");
});

test("a script holds nothing that would end it early in a page", async () => {
  const code = await script(`window.example = ["</script>", "<!--"];`);
  expect(code).not.toMatch(/<\/script|<!--/u);
});
