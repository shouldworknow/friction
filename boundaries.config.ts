import type { DependenciesPolicy } from "eslint-plugin-boundaries";

export const testHelperPatterns = ["**/testing.*", "**/testing/**"];

export const settings = {
  // Resolve the runtime export. The MCP SDK’s wildcard types mapping appends .d.ts to .js.
  "import/resolver": { typescript: { conditionNames: ["import", "node", "default"] } },
  "boundaries/flag-as-external": { unresolvableAlias: false },
  "boundaries/elements": [
    { type: "capability", pattern: "capabilities/*", partialMatch: false },
    { type: "example", pattern: "examples/*", partialMatch: false },
    { type: "evaluation", pattern: "evals", partialMatch: false },
    { type: "tool", pattern: "tools", partialMatch: false },
  ],
  "boundaries/files": [
    { category: "config", pattern: ["*.config.ts", "package.json"] },
    {
      category: "test",
      pattern: [
        "**/*.{test,spec}.*",
        ...testHelperPatterns.map(
          (pattern) => `{capabilities/*,examples/*,evals,tools}/${pattern}`,
        ),
      ],
      exclusive: true,
    },
    { category: "domain", pattern: "capabilities/*/core/**", exclusive: true },
    { category: "source", pattern: ["{capabilities,examples}/*/**", "{evals,tools}/**"] },
  ],
};

const permissions = {
  capability: ["capability"],
  example: ["capability"],
  evaluation: ["capability", "example"],
};

const config = { file: { categories: "config" } };
const domain = { file: { categories: "domain" } };
const nonDomain = { file: { categories: ["config", "source", "test"] } };
const samePackage = { element: { path: "{{ from.element.path }}" } };
const publicExport = { source: "@friction/**" };
const libraries = { module: { origin: ["core", "external"] } };

export const policies: DependenciesPolicy[] = [
  { from: nonDomain, allow: { to: [libraries, samePackage] } },
  { from: [{ element: { type: "tool" } }, config], allow: { to: config } },
  ...Object.entries(permissions).map(([type, targets]) => ({
    from: { element: { type }, ...nonDomain },
    dependency: publicExport,
    allow: { to: { element: { type: targets } } },
  })),

  { from: domain, allow: { to: { ...samePackage, ...domain } } },
  { from: domain, dependency: publicExport, allow: { to: domain } },
  {
    from: domain,
    dependency: { source: "effect/{Schema,Brand,Result,Option}" },
    allow: { to: { module: { origin: "external" } } },
  },

  // The last matching policy wins. Reserve both the helper files and the public subpath.
  {
    from: { file: { categories: { noneOf: ["test"] } } },
    disallow: [
      { to: { file: { categories: "test" } } },
      { dependency: { source: "@friction/*/testing{,/**}" } },
    ],
    message: "Only tests and test helpers can depend on test code.",
  },
];
