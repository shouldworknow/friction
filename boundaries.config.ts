import type { DependenciesPolicy } from "eslint-plugin-boundaries";

export const testHelperPatterns = ["**/testing.*", "**/testing/**"];
const roots = "{app,interfaces/*,capabilities/*,foundations/*,examples/*,evals,tools}";

export const settings = {
  // Resolve the runtime export. The MCP SDK’s wildcard types mapping appends .d.ts to .js.
  "import/resolver": { typescript: { conditionNames: ["import", "node", "default"] } },
  "boundaries/flag-as-external": { unresolvableAlias: false },
  "boundaries/elements": [
    { type: "app", pattern: "app", partialMatch: false },
    { type: "interface", pattern: "interfaces/*", partialMatch: false },
    { type: "foundation", pattern: "foundations/*", partialMatch: false },
    { type: "capability", pattern: "capabilities/*", partialMatch: false },
    { type: "example", pattern: "examples/*", partialMatch: false },
    { type: "evaluation", pattern: "evals", partialMatch: false },
    { type: "tool", pattern: "tools", partialMatch: false },
  ],
  "boundaries/files": [
    { category: "config", pattern: ["*.config.ts", "boundaries.plugin.ts", "package.json"] },
    {
      category: "test",
      pattern: [
        "**/*.{test,spec}.*",
        `${roots}/tests/**`,
        ...testHelperPatterns.map((pattern) => `${roots}/${pattern}`),
      ],
      exclusive: true,
    },
    { category: "domain", pattern: "capabilities/*/core/**", exclusive: true },
    { category: "source", pattern: `${roots}/**` },
  ],
};

const permissions = {
  app: ["interface", "capability", "foundation"],
  interface: ["capability", "foundation"],
  capability: ["capability", "foundation"],
  foundation: ["foundation"],
  example: ["capability"],
  evaluation: ["capability", "example"],
};

const config = { file: { categories: "config" } };
const domain = { file: { categories: "domain" } };
const nonDomain = { file: { categories: ["config", "source", "test"] } };
const samePackage = { element: { path: "{{ from.element.path }}" } };
const publicExport = { source: "@friction/**" };
const libraries = { module: { origin: ["core", "external"] } };

function layer(path: string) {
  return { file: { path: "capabilities/*/" + path, categories: "source" } };
}

const adapters = layer("{ai,web}/**");
const entry = layer("index.ts");
const operations = layer("operations/**");
const storage = layer("persistence/**");
const integrations = layer("integrations/**");
const changes = { file: { path: "capabilities/sources/operations/changes.ts" } };

const locks = { file: { path: "capabilities/{access,workspaces}/operations/locks.ts" } };
const restrictedExports: DependenciesPolicy[] = [
  {
    from: { file: { path: "!app/assembly/**" } },
    disallow: { dependency: { source: "@friction/*/assembly{,/**}" } },
    message: "Only application assembly can choose credential verification.",
  },
  {
    from: { element: { type: "capability" }, file: { categories: "source" } },
    dependency: { nodeKind: "export", kind: "value" },
    disallow: { to: { file: { path: "capabilities/access/operations/access.ts" } } },
    message: "Keep credential verification behind the restricted /assembly export.",
  },
  {
    from: { file: { path: "!capabilities/workspaces/operations/locks.ts" } },
    disallow: { dependency: { source: "@friction/access/locks{,/**}" } },
    message: "Only Workspaces can lock Access grants.",
  },
  {
    from: { file: { path: "!capabilities/sources/{operations/{changes,sources},testing}.ts" } },
    disallow: { dependency: { source: "@friction/workspaces/locks{,/**}" } },
    message: "Only Source writers can lock Workspaces.",
  },
  {
    from: [entry, adapters, operations],
    dependency: { nodeKind: "export" },
    disallow: { to: locks },
    message: "Keep transaction helpers behind the restricted /locks exports.",
  },
  {
    from: { file: { path: "!app/database/**" } },
    disallow: { dependency: { source: "@friction/*/schema{,/**}" } },
    message: "Only app/database/ can assemble capability schemas.",
  },
  {
    from: { element: { path: "!capabilities/{ingestion,sources}" } },
    disallow: [{ to: changes }, { dependency: { source: "@friction/sources/changes{,/**}" } }],
    message: "Only Ingestion can submit reviewed changes. Use its import workflow.",
  },
  {
    from: { file: { path: "!{app/assembly,interfaces/*}/**" } },
    disallow: { dependency: { source: "@friction/*/ai{,/**}" } },
    message: "Only interfaces and application assembly can consume agent tools.",
  },
];

const policies: DependenciesPolicy[] = [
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

  // The last matching policy wins. Narrow the general permissions above.
  { from: [entry, adapters], disallow: { to: [storage, integrations] } },
  { from: [entry, operations], disallow: { to: adapters } },
  { from: layer("ai/**"), disallow: { to: layer("web/**") } },
  { from: layer("web/**"), disallow: { to: layer("ai/**") } },
  { from: storage, disallow: { to: [entry, adapters, operations, integrations] } },
  { from: integrations, disallow: { to: [entry, adapters, operations, storage] } },
  {
    from: [entry, adapters],
    disallow: { to: changes },
    message: "Keep reviewed changes behind the restricted /changes export.",
  },
  {
    from: { element: { type: "capability" }, file: { categories: "source" } },
    dependency: { nodeKind: "export" },
    disallow: { to: changes },
    message: "Consume reviewed changes without re-exporting them.",
  },
  {
    from: operations,
    dependency: { nodeKind: "export" },
    disallow: { to: [storage, integrations] },
    message: "Expose operations instead of re-exporting private implementations.",
  },
  ...restrictedExports,
  {
    from: { file: { path: "interfaces/cli/**/{client,contract}{.ts,/**}", categories: "source" } },
    disallow: { to: { file: { path: "interfaces/cli/**/server{.ts,/**}" } } },
    message: "Share CLI contracts without importing server code.",
  },
  {
    from: { element: { path: "capabilities/access" } },
    disallow: { to: { element: { path: "capabilities/workspaces" } } },
    message: "Resolve Workspace selections before calling Access. Pass the resolved identity.",
  },
  {
    from: { file: { categories: { noneOf: ["test"] } } },
    disallow: [
      { to: { file: { categories: "test" } } },
      { dependency: { source: "@friction/*/testing{,/**}" } },
    ],
    message: "Only tests and test helpers can depend on test code.",
  },
];

export const dependencyOptions = {
  default: "disallow" as const,
  checkInternals: true,
  checkAllOrigins: true,
  policies,
  message:
    "Cannot import {{dependency.source}} here. Use a permitted public export across packages and keep core/ dependencies pure. See boundaries.config.ts and rerun vp lint.",
};
