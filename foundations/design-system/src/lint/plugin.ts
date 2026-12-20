import { type Visitor, definePlugin, defineRule } from "@oxlint/plugins";

import { featureStyles } from "./feature-styles.ts";
import { semanticTokens } from "./semantic-tokens.ts";

type Visited<Kind extends keyof Visitor> = Parameters<NonNullable<Visitor[Kind]>>[0];

/**
 * Oxlint rules that keep code on the design system. `semantic-tokens` applies
 * everywhere; `feature-styles` applies to applications and capabilities.
 */
export default definePlugin({
  meta: { name: "design-system" },
  rules: {
    "semantic-tokens": defineRule({
      create: (context) =>
        semanticTokens<Visited<"Property">>((node, message) => context.report({ node, message })),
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
