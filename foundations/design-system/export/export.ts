import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { version } from "react";

import { assets } from "./assets.ts";
import { bundles } from "./bundle.ts";
import { catalog } from "./catalog.ts";
import { checkContent } from "./content.ts";
import { type Files, root } from "./files.ts";
import { guides, withoutGuidance } from "./guides.ts";
import { previews } from "./previews.ts";
import { heights } from "./render.ts";
import { everyToken, fontFiles, stylesheet, tokens } from "./tokens.ts";

/**
 * Everything the design system artifact holds, made from the code: its files
 * under `project/`, and the images it keeps as uploads under `assets/`.
 */
export async function designSystem(): Promise<Files> {
  const all = tokens();
  const names = everyToken(all).map(({ name }) => name);
  const known = await catalog();
  const [bundled, shown] = await Promise.all([bundles(known, names), previews(known)]);
  const images = assets(known);
  checkContent({ ...known, tokens: all, images });
  const types = "project/components/index.d.ts";
  const declarations = String(bundled.get(types));
  const files = new Map([...bundled, ...fontFiles()]);
  const cover = readFileSync(
    join(import.meta.dirname, "content/components/Cover/preview.html"),
    "utf8",
  );
  const measured = await heights(
    new Map([...shown, ["Cover", () => cover]]),
    files,
    stylesheet(all),
  );
  return new Map([
    ...files,
    ...images,
    ...guides(known, declarations),
    ...[...shown].map(
      ([name, html]) =>
        [`project/components/${name}/preview.html`, html(measured.get(name) ?? 0)] as const,
    ),
    [types, withoutGuidance(declarations)],
    ["project/glossary.md", readFileSync(join(root, "../../docs/glossary.md"), "utf8")],
    ["project/tokens.json", `${JSON.stringify({ ...all, meta: provenance(images) }, null, 1)}\n`],
  ]);
}

/** Where the export came from, and what its uploads held, to compare the next one with. */
function provenance(images: Files) {
  const commit = execFileSync("git", ["describe", "--always", "--dirty", "--exclude=*"], {
    cwd: root,
    encoding: "utf8",
  });
  return {
    source: "github",
    repo: "shouldworknow/friction",
    ref: commit.trim(),
    package: "foundations/design-system",
    react: version,
    assets: Object.fromEntries(
      [...images].map(([path, content]) => [
        path.replace(/^assets\//u, ""),
        createHash("sha256").update(content).digest("hex").slice(0, 12),
      ]),
    ),
  };
}
