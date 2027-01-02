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
        // A story's play function tests the component it shows, and Storybook
        // renders and tests the stories.
        "**/*.stories.*",
        "foundations/*/.storybook/**",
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
  return { file: { path: `capabilities/*/${path}`, categories: "source" } };
}

const capabilitySource = { element: { type: "capability" }, file: { categories: "source" } };

// Apply the entry point restrictions to new files unless they belong to an allowed layer.
function outside(path: string) {
  return {
    ...capabilitySource,
    file: { ...capabilitySource.file, path: `!capabilities/*/${path}` },
  };
}

const outsideImplementation = outside("{operations,persistence,integrations}/**");
const adapters = layer("{ai,web}/**");
const entryPoint = layer("index.ts");
const operations = layer("operations/**");
const storage = layer("persistence/**");
const integrations = layer("integrations/**");

// The manifest check and dependency policies share the same restricted entry points.
export const restrictedExports = {
  accessLocks: {
    owner: "access",
    subpath: "locks",
    target: "operations/locks.ts",
    consumers: "capabilities/workspaces/operations/locks.ts",
    message: "Only Workspaces can lock Access grants.",
  },
  workspaceLocks: {
    owner: "workspaces",
    subpath: "locks",
    target: "operations/locks.ts",
    consumers: "capabilities/sources/{operations/{changes,removal},testing}.ts",
    message: "Only Source writers can lock Workspaces.",
  },
  changes: {
    owner: "sources",
    subpath: "changes",
    target: "operations/changes.ts",
    consumers: "capabilities/{ingestion,sources}/**",
    message: "Only Ingestion can submit reviewed changes. Use its import workflow.",
  },
  removal: {
    owner: "sources",
    subpath: "removal",
    target: "operations/removal.ts",
    consumers: "capabilities/investigations/operations/source-removal.ts",
    message:
      "Only Investigations can remove a Source. Use its removeSourceAndInvestigations, which says which Findings still cite it.",
  },
  assembly: {
    owner: "access",
    subpath: "assembly",
    target: "operations/access.ts",
    consumers: "app/assembly/**",
    message: "Only application assembly can choose credential verification.",
  },
  codingAgents: {
    owner: "analysis",
    subpath: "coding-agents",
    target: "integrations/coding-agents.ts",
    consumers: "evals/**",
    message: "Only evaluations can run a coding agent themselves. Use an operation of Analysis.",
  },
  schema: {
    owner: "*",
    subpath: "schema",
    target: "persistence/schema.ts",
    consumers: "app/database/**",
    message: "Only app/database/ can assemble capability schemas.",
  },
  ai: {
    owner: "*",
    subpath: "ai",
    target: "ai/**",
    consumers: "{app/assembly,interfaces/*}/**",
    message: "Only interfaces and application assembly can consume agent tools.",
  },
};

type RestrictedExport = (typeof restrictedExports)[keyof typeof restrictedExports];

function implementation({ owner, target }: RestrictedExport) {
  return { file: { path: `capabilities/${owner}/${target}` } };
}

function restrictConsumers(entry: RestrictedExport): DependenciesPolicy {
  // Reserve /assembly even on other packages. Resolve the file as well in case a package is renamed.
  const name = entry.subpath === "assembly" ? "*" : entry.owner;
  return {
    from: { file: { path: `!${entry.consumers}` } },
    disallow: [
      { dependency: { source: `@friction/${name}/${entry.subpath}{,/**}` } },
      { dependency: publicExport, to: implementation(entry) },
    ],
    message: entry.message,
  };
}

const changes = implementation(restrictedExports.changes);
const removal = implementation(restrictedExports.removal);
const locks = [restrictedExports.accessLocks, restrictedExports.workspaceLocks].map(implementation);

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
  {
    from: outsideImplementation,
    disallow: { to: [storage, integrations] },
    message: "Use an operation to access persistence or an integration.",
  },
  { from: outside("{ai,web}/**"), disallow: { to: adapters } },
  { from: layer("ai/**"), disallow: { to: layer("web/**") } },
  { from: layer("web/**"), disallow: { to: layer("ai/**") } },
  { from: storage, disallow: { to: [entryPoint, adapters, operations, integrations] } },
  { from: integrations, disallow: { to: [entryPoint, adapters, operations, storage] } },
  {
    from: outsideImplementation,
    disallow: { to: changes },
    message: "Keep reviewed changes behind the restricted /changes export.",
  },
  {
    from: capabilitySource,
    dependency: { nodeKind: "export" },
    disallow: { to: changes },
    message: "Consume reviewed changes without re-exporting them.",
  },
  {
    from: outsideImplementation,
    disallow: { to: removal },
    message: "Keep removing a Source behind the restricted /removal export.",
  },
  {
    from: capabilitySource,
    dependency: { nodeKind: "export" },
    disallow: { to: removal },
    message: "Consume removeSource without re-exporting it.",
  },
  {
    from: operations,
    dependency: { nodeKind: "export" },
    disallow: { to: [storage, integrations] },
    message: "Expose operations instead of re-exporting private implementations.",
  },
  ...Object.values(restrictedExports).map(restrictConsumers),
  {
    from: capabilitySource,
    dependency: { kind: "value" },
    disallow: { to: implementation(restrictedExports.assembly) },
    message: "Keep credential verification behind the restricted /assembly export.",
  },
  {
    from: { file: { path: restrictedExports.assembly.consumers, categories: "source" } },
    dependency: { nodeKind: "export", kind: "value" },
    disallow: { to: implementation(restrictedExports.assembly) },
    message: "Export the assembled service. Keep the credential factory in application assembly.",
  },
  {
    from: capabilitySource,
    dependency: { nodeKind: "export" },
    disallow: { to: locks },
    message: "Keep transaction helpers behind the restricted /locks exports.",
  },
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
    // Globs skip dot folders, so Storybook's configuration belongs to no package.
    from: { file: { path: "foundations/design-system/.storybook/**" } },
    allow: {
      to: { file: { path: "foundations/design-system/{src,styled-system,.storybook}/**" } },
    },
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
