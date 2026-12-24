import { globSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

import type { Catalog } from "./catalog.ts";
import type { Files } from "./files.ts";
import { everyToken, type tokens } from "./tokens.ts";

interface Known extends Pick<Catalog, "exports"> {
  tokens: ReturnType<typeof tokens>;
  images: Files;
}

// What the guidance names that isn't the design system's own: a page's
// settings, and components' props.
const elsewhere = new Set(["prefers-color-scheme", "style", "tentative"]);

/** Fails when written guidance names what the code no longer has. */
export function checkContent(known: Known, directory = join(import.meta.dirname, "content")): void {
  const unknown = globSync("**/*.{md,html}", { cwd: directory }).flatMap((file) =>
    missing(readFileSync(join(directory, file), "utf8"), known).map((name) => `${name} in ${file}`),
  );
  if (unknown.length > 0) {
    throw new Error(`export/content names what the code doesn't have: ${unknown.join(", ")}`);
  }
}

/** The tokens, images and components a text names, in code or as variables, that aren't known. */
export function missing(text: string, { exports, tokens: all, images }: Known): string[] {
  const variables = new Set([
    ...everyToken(all).map(({ name }) => name),
    ...Object.keys(all.type.families).map((family) => `font-${family}`),
  ]);
  const names = [
    ...variables,
    ...all.type.groups.flatMap(({ styles }) => styles.map(({ name }) => name)),
    ...[...images.keys()].map((path) => basename(path, ".svg").replace(/-(?:light|dark)$/u, "")),
    ...elsewhere,
  ];
  // Part of a name, such as `illustration-` or `-border`, stands for several.
  const isKnown = (name: string) =>
    names.some(
      (known) =>
        known === name ||
        (name.endsWith("-") && known.startsWith(name)) ||
        (name.startsWith("-") && known.endsWith(name)),
    );
  const found = (pattern: RegExp) => [...text.matchAll(pattern)].map(([, name = ""]) => name);
  return [
    ...found(/`(-?[a-z][a-z0-9-]*)`/gu).filter((name) => !isKnown(name)),
    ...found(/var\(--([a-z0-9-]+)\)/gu).filter((name) => !variables.has(name)),
    ...found(/`([A-Z][a-z]+\w*)`/gu).filter((name) => !exports.includes(name)),
  ];
}
