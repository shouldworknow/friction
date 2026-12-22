import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {},
  staged: {
    "*": [
      "vp fmt --no-error-on-unmatched-pattern",
      "vp lint --deny-warnings --no-error-on-unmatched-pattern",
    ],
  },
  lint: {
    options: { typeAware: true, typeCheck: true },
    plugins: ["typescript", "unicorn", "oxc", "vitest"],
    jsPlugins: ["./foundations/design-system/src/lint/plugin.ts"],
    categories: { correctness: "error", suspicious: "error" },
    rules: {
      "typescript/no-explicit-any": "error",
      "typescript/no-misused-promises": "error",
      "typescript/no-unsafe-argument": "error",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-return": "error",
      "typescript/switch-exhaustiveness-check": "error",
      "vitest/no-conditional-in-test": "error",
      complexity: ["error", 10],
      "max-depth": ["error", 3],
      "max-lines-per-function": ["error", { max: 60, skipBlankLines: true, skipComments: true }],
      "design-system/semantic-tokens": "error",
      "design-system/no-middle-dot": "error",
    },
    overrides: [
      {
        files: ["tools/**"],
        // Vitest needs DOM declarations, but these tools run in Node.js.
        rules: { "no-restricted-globals": ["error", "document", "window"] },
      },
      {
        // Features arrange design system components rather than styling them.
        files: ["apps/**", "capabilities/**"],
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
    projects: [{ extends: true, test: { name: "unit" } }, "foundations/design-system"],
    coverage: {
      include: ["tools/**/*.ts", "capabilities/*/src/**/*.ts", "foundations/*/src/**/*.ts"],
      reporter: ["text"],
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
});
