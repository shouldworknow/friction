import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseSync, type Plugin } from "vite-plus";

import { script } from "./bundle.ts";
import type { Card, Catalog } from "./catalog.ts";
import { root } from "./files.ts";
import { modules } from "./modules.ts";
import { type Shown, shown } from "./shown.ts";

/** A card's live preview: a page that shows its stories. */
export interface Preview {
  /** The page, given the height it takes. */
  html: (height: number) => string;
  /** Pixels, when its choices set them. */
  width?: number | undefined;
  height?: number | undefined;
}

/** Bundles every card's stories to run on the design system's own bundle. */
export async function previews({
  cards,
  exports,
}: Pick<Catalog, "cards" | "exports">): Promise<ReadonlyMap<string, Preview>> {
  const gone = Object.keys(shown).find((name) => !cards.some((card) => card.name === name));
  if (gone !== undefined) throw new Error(`Nothing is named ${gone} any more. Update ${choices}`);
  return new Map(
    await Promise.all(
      cards.map(async (card) => [card.name, await preview(card, exports)] as const),
    ),
  );
}

const choices = "export/shown.ts";

/** One card's preview. */
export async function preview(card: Card, exports: string[]): Promise<Preview> {
  const options = shown[card.name] ?? {};
  const code = await onThePage(card.name, entry(card, options), exports);
  const several = !exports.includes(card.name);
  return {
    html: (height) => page(card, code, { ...options, several, height }),
    width: options.width,
    height: options.height,
  };
}

/** Bundles a module to take React, the components and their icons from the page. */
export async function onThePage(name: string, module: string, exports: string[]): Promise<string> {
  const code = await script(module, {
    // The page provides React, and JSX reads better in full.
    oxc: { jsx: { runtime: "classic", development: false } },
    plugins: [storybook, components(), withoutTests],
    build: {
      minify: false,
      rolldownOptions: {
        shimMissingExports: true,
        treeshake: { manualPureFunctions: ["createContext", "fn"] },
        output: {
          comments: { annotation: false, jsdoc: false, legal: false },
          globals: {
            react: "React",
            "react-dom": "ReactDOM",
            components: "Friction",
            "lucide-react": "Friction.icons",
          },
        },
      },
    },
  });
  // Its own copy of a context would never meet the one the components read.
  const internal = /\bcreateContext\b/u.test(code) ? ["createContext"] : [];
  internal.push(
    ...[...code.matchAll(/\bcomponents\.(\w+)/gu)]
      .map(([, used = ""]) => used)
      .filter((used) => !exports.includes(used)),
  );
  if (internal.length > 0) {
    throw new Error(
      `${name}'s preview uses ${internal[0]}, which isn't public. Show other stories in ${choices}`,
    );
  }
  return code;
}

/** The stories to show, by export name, each with the words that name it. */
function named(card: Card, { without = [], names = {} }: Shown): [string, string][] {
  const gone = [...without, ...Object.keys(names)].find((story) => !card.stories.has(story));
  if (gone !== undefined) {
    throw new Error(`${card.name} has no documented story ${gone}. Update ${choices}`);
  }
  const stories = [...card.stories].filter(
    ([story]) =>
      story in names ||
      !(without.includes(story) || (story === "Playground" && card.stories.size > 1)),
  );
  return stories.map(([story, words]) => [story, names[story] ?? words]);
}

const mount = (content: string, { pressed }: Shown) =>
  `${pressed ? `setTimeout(() => document.querySelector("button").click(), 100);\n` : ""}ReactDOM.createRoot(document.getElementById("root")).render(<Friction.Announcer>${content}</Friction.Announcer>);`;

function entry(card: Card, options: Shown): string {
  if (options.page !== undefined) {
    return `import { ${options.page} } from "/export/${options.page}.tsx";\n${mount(`<${options.page} />`, options)}`;
  }
  const stories = named(card, options);
  const sections = stories.map(
    ([story, name]) =>
      `<section><h2>{${JSON.stringify(name)}}</h2><Story of={${story}} /></section>`,
  );
  return `
import meta, { ${stories.map(([story]) => story).join(", ")} } from "/${card.file}";
function Story({ of }) {
  const args = { ...meta.args, ...of.args };
  const render = of.render ?? meta.render ?? ((props) => React.createElement(meta.component, props));
  const decorators = [of.decorators ?? [], meta.decorators ?? []].flat();
  const Drawn = decorators.reduce((Inner, wrap) => () => wrap(Inner, { args }), () => render(args, { args }));
  return Drawn();
}
${mount(stories.length === 1 ? `<Story of={${stories[0]?.[0]}} />` : `<div className="states">${sections.join("")}</div>`, options)}
`;
}

/** Stories import test helpers beside what they show, which only their tests use. */
const storybook = modules({
  "storybook/test": "export const fn = (implementation = () => {}) => implementation;",
});

/** Takes React, icons and the public components from the page instead of bundling them. */
function components(): Plugin {
  const index = readFileSync(join(root, "src/index.ts"), "utf8");
  const files = new Set([
    join(root, "src/index.ts"),
    ...parseSync("index.ts", index).module.staticExports.flatMap(({ entries }) =>
      entries.flatMap(({ moduleRequest, isType }) =>
        moduleRequest && !isType ? [join(root, "src", moduleRequest.value)] : [],
      ),
    ),
  ]);
  return {
    name: "design-system-export:components",
    enforce: "pre",
    resolveId(id, importer = "") {
      if (["react", "react-dom", "lucide-react"].includes(id)) return { id, external: true };
      const published = id.startsWith(".") && files.has(resolve(dirname(importer), id));
      return published ? { id: "components", external: true } : undefined;
    },
  };
}

const testing = new Set(["play", "tags", "parameters", "argTypes", "subcomponents", "beforeEach"]);

/** Leaves out what stories hold for Storybook and tests, so a preview reads as an example. */
const withoutTests: Plugin = {
  name: "design-system-export:without-tests",
  enforce: "pre",
  transform(source, id) {
    return id.endsWith(".stories.tsx") ? { code: withoutTestCode(source) } : undefined;
  },
};

export function withoutTestCode(source: string): string {
  const { program } = parseSync("story.tsx", source);
  const cuts = program.body.flatMap((statement) => {
    const declaration =
      statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
    if (declaration?.type !== "VariableDeclaration") return [];
    const [value] = declaration.declarations.map(({ init }) =>
      init?.type === "TSSatisfiesExpression" ? init.expression : init,
    );
    if (value?.type !== "ObjectExpression") return [];
    return value.properties.filter(
      (property) =>
        property.type === "Property" &&
        property.key.type === "Identifier" &&
        testing.has(property.key.name),
    );
  });
  return cuts.reduceRight(
    (code, { start, end }) => code.slice(0, start) + code.slice(end).replace(/^,/u, ""),
    source,
  );
}

function page(
  { name, group }: Card,
  code: string,
  { height, width, column, bleed, several }: Shown & { height: number; several: boolean },
): string {
  const columns = column ? `repeat(auto-fit, minmax(min(100%, ${column}), 1fr))` : "minmax(0, 1fr)";
  const size = `height=${height}${width === undefined ? "" : ` width=${width}`}${several ? " page" : ""}`;
  return `<!-- @dsCard group="${group}" ${size} -->
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${name}</title>
<style>
  body { margin: 0; height: auto; }
  #root { padding: ${bleed ? "0" : "var(--spacing-6)"}; }
  .states { display: grid; gap: var(--spacing-8); grid-template-columns: ${columns}; align-items: start; }
  .states > section { min-width: 0; }
  .states > section > h2 { margin: 0 0 var(--spacing-3); font: 400 0.75rem/1.45 var(--font-sans); color: var(--text-muted); }
</style>
</head>
<body>
<div id="root"></div>
<script>
${code}</script>
</body>
</html>
`;
}
