import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSync, type Plugin } from "vite-plus";

import { root } from "./files.ts";

/** Serves modules that no file holds, by name. */
export function modules(sources: { [name: string]: string }): Plugin {
  return {
    name: "design-system-export:modules",
    enforce: "pre",
    resolveId: (id) => (id in sources ? id : undefined),
    load: (id) => sources[id],
  };
}

function importedIcons(file: string, source: string): string[] {
  return parseSync(file, source)
    .module.staticImports.filter(({ moduleRequest }) => moduleRequest.value === "lucide-react")
    .flatMap(({ entries }) => entries)
    .flatMap(({ importName, isType }) => (isType || !importName.name ? [] : [importName.name]));
}

/** A module of every Lucide icon the source draws, beside those only tests do. */
export function iconModule(): string {
  const names = globSync("src/**/*.{ts,tsx}", { cwd: root })
    .filter((file) => !file.endsWith(".behavior.stories.tsx"))
    .flatMap((file) => importedIcons(file, readFileSync(join(root, file), "utf8")));
  return `export { ${[...new Set(names)].toSorted().join(", ")} } from "lucide-react";`;
}
