import { readFileSync } from "node:fs";
import { join } from "node:path";

import { type Files, root } from "./files.ts";

// The rest is about changing the design system in this repository.
const shared = ["Colors", "Writing", "Visual details"];

/**
 * What to know when designing with it: this repository's own pages, and how to
 * build with the components elsewhere, which only the artifact's readers need.
 */
export function handbook(): Files {
  return new Map([
    ["project/README.md", `${rules(read("README.md"))}\n${read("export/building.md")}`],
    ["project/experience.md", read("../../docs/product/experience.md")],
    ["project/glossary.md", read("../../docs/glossary.md")],
  ]);
}

/** The design system's introduction and shared rules, named as the artifact has them. */
export function rules(readme: string): string {
  const [introduction = "", ...sections] = readme.split(/^(?=## )/mu);
  const chosen = shared.map((title) => {
    const section = sections.find((text) => text.startsWith(`## ${title}\n`));
    if (section === undefined) throw new Error(`The design system's README has no "${title}"`);
    return section.trim();
  });
  const [, summary = ""] = introduction.split("\n\n");
  const text = `${[summary.trim(), ...chosen].join("\n\n")}\n`
    // The artifact holds these pages, but shows a link to one as its source.
    .replaceAll(/\[([^\]]*)\]\([^)]*\/(?:experience|glossary)\.md\)/gu, "$1")
    .replaceAll("`brand/", "`friction-");
  const [lost] = /\]\((?!https:)[^)]*\)/u.exec(text) ?? [];
  if (lost !== undefined) throw new Error(`The artifact has nowhere for the link ${lost}`);
  return text;
}

function read(path: string): string {
  return readFileSync(join(root, path), "utf8");
}
