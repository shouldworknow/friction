import { defineConfig } from "vite-plus";
import { dependencyOptions, settings } from "./boundaries.config.ts";

const vagueMatchers = Object.fromEntries(
  ["", "soft.", "poll.", "resolves.", "rejects.", "soft.resolves.", "soft.rejects."]
    .flatMap((modifier) => [modifier, modifier + "not."])
    .flatMap((modifier) =>
      ["toBeTruthy", "toBeFalsy", "toBeDefined", "toMatchSnapshot"].map((name) => modifier + name),
    )
    .map((matcher) => [
      matcher,
      "Assert the expected value so the test explains what correct means.",
    ]),
);

export default defineConfig({
  fmt: {},
  staged: {
    "*": [
      "vp fmt --no-error-on-unmatched-pattern",
      "vp lint --deny-warnings --no-error-on-unmatched-pattern",
    ],
  },
  lint: {
    options: { typeAware: true, typeCheck: true, reportUnusedDisableDirectives: "error" },
    plugins: ["typescript", "unicorn", "oxc", "vitest", "import"],
    jsPlugins: ["eslint-plugin-boundaries", "./boundaries.plugin.ts"],
    settings,
    categories: { correctness: "error", suspicious: "error" },
    overrides: [
      // Module augmentations can import the module they extend for its declarations alone.
      { files: ["**/*.d.ts"], rules: { "import/no-unassigned-import": "off" } },
      { files: ["capabilities/**", "foundations/**"], rules: { "no-console": "error" } },
      // The benchmark CLI prints the report and sanitized failures.
      {
        files: ["capabilities/ingestion/testing/redaction-benchmark/cli.ts"],
        rules: { "no-console": "off" },
      },
    ],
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
      complexity: ["error", 10],
      "max-depth": ["error", 3],
      "max-lines-per-function": ["error", { max: 60, skipBlankLines: true, skipComments: true }],
    },
  },
  test: {
    allowOnly: false,
    coverage: {
      include: [
        "app/**/*.ts",
        "interfaces/**/*.ts",
        "foundations/**/*.ts",
        "capabilities/**/*.ts",
        "evals/**/*.ts",
        "examples/**/*.ts",
        "tools/**/*.ts",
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
