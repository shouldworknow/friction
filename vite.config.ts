import { globSync } from "node:fs";
import { defineConfig, type Plugin } from "vite-plus";
import type { CliOptions } from "vite-plus/test/node";
import { dependencyOptions, settings } from "./boundaries.config.ts";

const vagueMatchers = Object.fromEntries(
  ["", "soft.", "poll.", "resolves.", "rejects.", "soft.resolves.", "soft.rejects."]
    .flatMap((modifier) => [modifier, `${modifier}not.`])
    .flatMap((modifier) =>
      ["toBeTruthy", "toBeFalsy", "toBeDefined", "toMatchSnapshot"].map((name) => modifier + name),
    )
    .map((matcher) => [
      matcher,
      "Assert the expected value so the test explains what correct means.",
    ]),
);

// With --project, Vitest matches coverage patterns against each project's root rather than this one.
// For any project but "unit" they match nothing, and an empty report passes every threshold.
const completeCoverage: Plugin = {
  name: "complete-coverage",
  config({ test: { coverage, project = [] } = {} }: { test?: CliOptions }) {
    const partial = [project].flat().filter((name) => name !== "unit");
    if (!coverage?.enabled || partial.length === 0) return;
    throw new Error(
      `--project ${partial.join(", ")} would leave files out of the coverage report. Measure every project, or "unit" alone.`,
    );
  },
};

export default defineConfig({
  plugins: [completeCoverage],
  // TanStack Router generates and formats this file.
  fmt: { ignorePatterns: ["interfaces/web/src/routeTree.gen.ts"] },
  staged: {
    "*": [
      "vp fmt --no-error-on-unmatched-pattern",
      "vp lint --deny-warnings --no-error-on-unmatched-pattern",
    ],
  },
  lint: {
    ignorePatterns: ["interfaces/web/src/routeTree.gen.ts"],
    options: { typeAware: true, typeCheck: true, reportUnusedDisableDirectives: "error" },
    plugins: ["typescript", "unicorn", "oxc", "vitest", "import"],
    jsPlugins: [
      "eslint-plugin-boundaries",
      "./boundaries.plugin.ts",
      "@friction/design-system/lint",
    ],
    settings,
    categories: { correctness: "error", suspicious: "error" },
    rules: {
      "boundaries/no-unknown-files": "error",
      "boundaries/no-unknown-dependencies": "error",
      "boundaries/dependencies": ["error", dependencyOptions],
      "friction/reexports": "error",
      "friction/suppression-reason": "error",
      "import/no-cycle": ["error", { ignoreTypes: false }],
      // Cycle detection needs import declarations to see type dependencies.
      "typescript/consistent-type-imports": ["error", { disallowTypeAnnotations: true }],
      "typescript/ban-ts-comment": "error",
      "typescript/no-deprecated": "error",
      "typescript/no-explicit-any": "error",
      "typescript/no-misused-promises": "error",
      "typescript/no-non-null-assertion": "error",
      "typescript/no-unnecessary-condition": [
        "error",
        { allowConstantLoopConditions: "only-allowed-literals" },
      ],
      "typescript/no-unsafe-argument": "error",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-return": "error",
      "typescript/only-throw-error": "error",
      "typescript/prefer-nullish-coalescing": "error",
      "typescript/prefer-optional-chain": "error",
      "typescript/prefer-promise-reject-errors": "error",
      "typescript/return-await": "error",
      "typescript/switch-exhaustiveness-check": "error",
      // Vitest needs DOM declarations, but this code runs in Node.js.
      "no-restricted-globals": ["error", "document", "window"],
      "vitest/no-conditional-in-test": "error",
      "vitest/no-restricted-matchers": ["error", vagueMatchers],
      eqeqeq: ["error", "always", { null: "ignore" }],
      "import/no-mutable-exports": "error",
      "no-empty": "error",
      "no-param-reassign": "error",
      "no-useless-assignment": "error",
      "prefer-template": "error",
      complexity: ["error", 10],
      "max-depth": ["error", 3],
      "max-lines-per-function": ["error", { max: 60, skipBlankLines: true, skipComments: true }],
    },
    overrides: [
      // Module augmentations can import the module they extend for its declarations alone.
      { files: ["**/*.d.ts"], rules: { "import/no-unassigned-import": "off" } },
      { files: ["capabilities/**", "foundations/**"], rules: { "no-console": "error" } },
      // The benchmark CLI prints the report and sanitized failures.
      {
        files: ["capabilities/ingestion/testing/redaction-benchmark/cli.ts"],
        rules: { "no-console": "off" },
      },
      // The design system and the pages run in the browser.
      {
        files: ["foundations/design-system/**", "interfaces/web/src/**"],
        rules: { "no-restricted-globals": "off" },
      },
      {
        // Coverage doesn't measure components, so the complexity check at the end of CI allows them
        // about this much. Say so in the editor.
        files: ["interfaces/web/src/**/*.tsx"],
        rules: { complexity: ["error", 4] },
      },
      {
        // Styles and words in the interface.
        files: ["foundations/design-system/**", "**/*.tsx"],
        rules: { "design-system/semantic-tokens": "error", "design-system/no-middle-dot": "error" },
      },
      {
        // Stylesheets and fonts apply when imported.
        files: [
          "foundations/design-system/.storybook/preview.tsx",
          "foundations/design-system/src/fonts.ts",
          "interfaces/web/src/routes/__root.tsx",
        ],
        rules: { "import/no-unassigned-import": "off" },
      },
      {
        // Features arrange design system components rather than styling them.
        files: ["app/**", "interfaces/**", "capabilities/**"],
        rules: {
          "design-system/feature-styles": "error",
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: [
                    "**/styled-system/{jsx,patterns,recipes}",
                    "**/styled-system/{jsx,patterns,recipes}/*",
                  ],
                  message: "Use the design system's components, and css() for layout.",
                },
              ],
            },
          ],
        },
      },
    ],
  },
  test: {
    allowOnly: false,
    // Packages with their own Vite configuration, such as the design system's browser tests.
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          // Checks also run this configuration in small workspaces that lack the file.
          globalSetup: globSync("app/testing/global-setup.ts"),
        },
      },
      "foundations/*/vite.config.ts",
    ],
    coverage: {
      include: [
        "app/**/*.ts",
        "interfaces/**/*.ts",
        // The design system's components are measured through their stories.
        "foundations/**/*.{ts,tsx}",
        "capabilities/**/*.ts",
        "evals/**/*.ts",
        "examples/**/*.ts",
        "tools/**/*.ts",
      ],
      exclude: [
        "**/*.stories.tsx",
        // Lint loads the design system's plugin in a subprocess outside Vitest
        // coverage, and only Storybook's own pages use its docs page.
        "foundations/design-system/{vite.config.ts,src/lint/plugin.ts}",
        "foundations/design-system/.storybook/{main.ts,DocsPage.tsx}",
      ],
      // Fallow reads the JSON report to score complex functions by their coverage.
      reporter: ["text", "json"],
      thresholds: {
        lines: 90,
        branches: 90,
        functions: 90,
        statements: 90,
        "capabilities/*/core/**/*.ts": { lines: 100, branches: 100 },
      },
    },
  },
});
