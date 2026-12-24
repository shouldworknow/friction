import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { Catalog } from "./catalog.ts";
import { everyToken, type tokens } from "./tokens.ts";

interface Known extends Pick<Catalog, "exports"> {
  tokens: ReturnType<typeof tokens>;
}

// What the guidance names that isn't the design system's own.
const elsewhere = ["prefers-color-scheme", "style"];

/** Fails when what's written for the artifact names what the code no longer has. */
export function checkContent(known: Known): void {
  const directory = import.meta.dirname;
  const written = globSync(["building.md", "content/**/*.{md,html}"], { cwd: directory });
  const unknown = written.flatMap((file) =>
    missing(readFileSync(join(directory, file), "utf8"), known).map((name) => `${name} in ${file}`),
  );
  if (unknown.length > 0) {
    throw new Error(`export/ names what the code doesn't have: ${unknown.join(", ")}`);
  }
}

/** The tokens and components a text names, in code or as variables, that aren't known. */
export function missing(text: string, { exports, tokens: all }: Known): string[] {
  const variables = [
    ...everyToken(all).map(({ name }) => name),
    ...Object.keys(all.type.families).map((family) => `font-${family}`),
  ];
  const styles = all.type.groups.flatMap((group) => group.styles.map(({ name }) => name));
  const names = [...variables, ...styles, ...elsewhere];
  const unknown = (pattern: RegExp, known: string[]) =>
    [...text.matchAll(pattern)].flatMap(([, name = ""]) => (known.includes(name) ? [] : [name]));
  return [
    ...unknown(/`([a-z][a-z0-9-]*)`/gu, names),
    ...unknown(/var\(--([a-z0-9-]+)\)/gu, variables),
    ...unknown(/`([A-Z][a-z]+\w*)`/gu, exports),
  ];
}
