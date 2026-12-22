import { type Visitor, definePlugin, defineRule } from "@oxlint/plugins";

import { featureStyles } from "./feature-styles.ts";
import { middleDotMessage, middleDots } from "./middle-dot.ts";
import { semanticTokens } from "./semantic-tokens.ts";

type Visited<Kind extends keyof Visitor> = Parameters<NonNullable<Visitor[Kind]>>[0];

/**
 * Oxlint rules that keep code on the design system. `semantic-tokens` and
 * `no-middle-dot` apply everywhere; `feature-styles` applies to applications
 * and capabilities.
 */
export default definePlugin({
  meta: { name: "design-system" },
  rules: {
    "semantic-tokens": defineRule({
      create: (context) =>
        semanticTokens<Visited<"Property">>((node, message) => context.report({ node, message })),
    }),
    // In strings, markup and comments alike, since comments become the docs.
    "no-middle-dot": defineRule({
      create: (context) => ({
        Program() {
          const { sourceCode } = context;
          for (const offset of middleDots(sourceCode.text)) {
            const start = sourceCode.getLocFromIndex(offset);
            const end = sourceCode.getLocFromIndex(offset + 1);
            context.report({ loc: { start, end }, message: middleDotMessage });
          }
        },
      }),
    }),
    "feature-styles": defineRule({
      create: (context) =>
        featureStyles<
          Visited<"Property">,
          Visited<"CallExpression">,
          Visited<"SpreadElement">,
          Visited<"JSXAttribute">
        >((node, message) => context.report({ node, message })),
    }),
  },
});
