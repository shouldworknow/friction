import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { build, type InlineConfig, type Plugin } from "vite-plus";
import { build as pack } from "vite-plus/pack";

import type { Catalog } from "./catalog.ts";
import { type Files, root } from "./files.ts";
import { iconModule, modules } from "./modules.ts";

/** Bundles a module into one classic script, which a page can load on its own. */
export async function script(
  entry: string,
  { build: options, plugins = [], ...config }: InlineConfig = {},
): Promise<string> {
  const output = [options?.rolldownOptions?.output ?? {}].flat()[0];
  const result = await build({
    configFile: false,
    root,
    // Rolldown warns of every "use client", which means nothing in a script.
    logLevel: "error",
    // Reading the stories, or testing this, leaves NODE_ENV set for development.
    define: { "process.env.NODE_ENV": '"production"' },
    oxc: { jsx: { development: false } },
    ...config,
    plugins: [modules({ "virtual:entry.tsx": entry }), ...plugins],
    build: {
      write: false,
      modulePreload: false,
      ...options,
      rolldownOptions: {
        ...options?.rolldownOptions,
        input: "virtual:entry.tsx",
        output: { format: "iife", comments: { legal: true }, ...output },
      },
    },
  });
  const [bundled] = [result].flat();
  if (bundled === undefined || !("output" in bundled)) throw new Error("Nothing was bundled");
  // A page would end the script or start a comment at these.
  return bundled.output[0].code.replaceAll(/<(?=\/script|!--)/giu, "\\x3C");
}

// React comes from the page, so the previews and the components share one.
const fromPage = (names: { [module: string]: string }): Plugin =>
  modules(
    Object.fromEntries(
      Object.entries(names).map(([module, name]) => [module, `module.exports = window.${name};`]),
    ),
  );

/** Panda names every color `--colors-…`, and the artifact drops the prefix. */
const withoutPrefix = (code: string) => code.replaceAll("--colors-", "--");

/** The components, React and the types, as a page loads them. */
export async function bundles({ cards, exports }: Catalog, tokenNames: string[]): Promise<Files> {
  const header = {
    format: 4,
    namespace: "Friction",
    components: cards.filter(({ name }) => exports.includes(name)).map(({ name }) => ({ name })),
  };
  const [react, reactDom, library, styles, types] = await Promise.all([
    script(`import React from "react"; window.React = React;`),
    script(
      `import ReactDOM from "react-dom"; import * as client from "react-dom/client";
      window.ReactDOM = { ...ReactDOM, ...client };`,
      { plugins: [fromPage({ react: "React" })] },
    ),
    script(
      `import * as components from "/src/index.ts"; import * as icons from "virtual:icons";
      window.Friction = { ...components, icons };`,
      {
        plugins: [
          fromPage({ react: "React", "react-dom": "ReactDOM" }),
          modules({ "virtual:icons": iconModule() }),
        ],
      },
    ),
    panda(),
    declarations(),
  ]);
  return new Map([
    ["project/components/lib/react.production.js", react],
    ["project/components/lib/react-dom.production.js", reactDom],
    [
      "project/components/bundle.js",
      `/* @ds-bundle: ${JSON.stringify(header)} */\n${withoutPrefix(library)}`,
    ],
    ["project/components/bundle.css", componentStyles(styles, new Set(tokenNames))],
    ["project/components/index.d.ts", types],
  ]);
}

/** The package's own Panda CSS build, with every component's styles. */
async function panda(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "design-system-export-"));
  try {
    const file = join(directory, "styles.css");
    const command = join(root, "node_modules/.bin/panda");
    await promisify(execFile)(command, ["cssgen", "--outfile", file], { cwd: root });
    return await readFile(file, "utf8");
  } finally {
    await rm(directory, { recursive: true });
  }
}

/** Styles that take their values from the tokens, so changing a token changes them. */
export function componentStyles(css: string, tokenNames: ReadonlySet<string>): string {
  const lines = withoutPrefix(css)
    .replace(/--fonts-sans: [^;]+;/u, "--fonts-sans: var(--font-sans);")
    .replace(/--fonts-mono: [^;]+;/u, "--fonts-mono: var(--font-mono);")
    .split("\n")
    .filter((line) => !tokenNames.has(/^\s+--([a-z0-9-]+):/u.exec(line)?.[1] ?? ""));
  return `/* Friction's components. Load tokens.css first: it holds the tokens' values. */\n${lines.join("\n")}`;
}

/** The public types in one file, with each part named after its component. */
async function declarations(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "design-system-export-"));
  try {
    await pack({
      config: false,
      cwd: root,
      entry: "src/index.ts",
      format: "esm",
      outDir: directory,
      dts: { dtsOnly: true },
      logLevel: "error",
      // Declarations can't include a drawing, which only Vite can import.
      deps: { neverBundle: [/\?raw$/u] },
    });
    return simplified(namedParts(await readFile(join(directory, "index.d.mts"), "utf8")));
  } finally {
    await rm(directory, { recursive: true });
  }
}

/**
 * Names each part after its component, such as `TableRow` for `Table.Row`,
 * since the bundler numbers those that share a name.
 */
export function namedParts(types: string): string {
  const compounds = types.matchAll(
    /^(?:export )?declare const (\w+)(?:\$\d+)?: \{\n((?: {2}\w+: typeof .+;\n)+)\}/gmu,
  );
  const names = new Map(
    [...compounds].flatMap(([, component = "", body = ""]) =>
      [...body.matchAll(/(\w+): typeof ([\w$]+);/gu)].map(
        ([, part = "", local = ""]) => [local, component + part] as const,
      ),
    ),
  );
  return types.replaceAll(
    /(?<=\b(?:typeof|declare function|declare const) )[\w$]+/gu,
    (name) => names.get(name) ?? name,
  );
}

/** What components return, which TypeScript spells out in full. */
function simplified(types: string): string {
  return types
    .replaceAll(
      /import\("react"\)\.(?:JSX\.Element|DetailedReactHTMLElement<\{.*?\n\}, HTMLElement>)/gsu,
      "ReactElement",
    )
    .replace(/^import \{ (?=.*from "react";)/u, "import { ReactElement, ");
}
