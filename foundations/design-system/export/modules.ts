import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite-plus";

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

/** A module of every Lucide icon the source draws. */
export function iconModule(): string {
  const names = globSync("src/**/*.{ts,tsx}", { cwd: root }).flatMap((file) =>
    [...readFileSync(join(root, file), "utf8").matchAll(/import \{([^}]*)\} from "lucide-react"/gu)]
      .flatMap(([, imported = ""]) => imported.split(","))
      .map((name) => name.trim().split(" as ")[0] ?? "")
      .filter((name) => name !== "" && !name.startsWith("type ")),
  );
  return `export { ${[...new Set(names)].toSorted().join(", ")} } from "lucide-react";`;
}
