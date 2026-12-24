import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { Catalog } from "./catalog.ts";
import { everyToken, type tokens } from "./tokens.ts";

type Known = Pick<Catalog, "exports"> & { tokens: ReturnType<typeof tokens> };

/** Fails when written guidance names a token or component that the code no longer has. */
export function checkContent(known: Known, directory = join(import.meta.dirname, "content")): void {
  const unknown = globSync("**/*.{md,html}", { cwd: directory }).flatMap((file) =>
    missing(readFileSync(join(directory, file), "utf8"), known).map((name) => `${name} in ${file}`),
  );
  if (unknown.length > 0) {
    throw new Error(`export/content names what the code doesn't have: ${unknown.join(", ")}`);
  }
}

/** The names a text gives as code, or uses as variables, that aren't known. */
export function missing(text: string, { exports, tokens: all }: Known): string[] {
  const names = new Set([
    ...everyToken(all).map(({ name }) => name),
    ...all.type.groups.flatMap(({ styles }) => styles.map(({ name }) => name)),
  ]);
  // What a name starts with says whether it's meant as a token: `text-muted`
  // is, and `data-theme` isn't.
  const families = new Set([...names].map((name) => name.split("-")[0]));
  const quoted = [...text.matchAll(/`([a-z]+(?:-[a-z0-9]+)+)`/gu)].map(([, name = ""]) => name);
  const variables = [...text.matchAll(/var\(--([a-z0-9-]+)\)/gu)].map(([, name = ""]) => name);
  const components = [...text.matchAll(/`([A-Z][a-z]+\w*)`/gu)].map(([, name = ""]) => name);
  return [
    ...quoted.filter((name) => families.has(name.split("-")[0]) && !names.has(name)),
    ...variables.filter((name) => !names.has(name) && !/^font-(?:sans|mono)$/u.test(name)),
    ...components.filter((name) => !exports.includes(name)),
  ];
}
