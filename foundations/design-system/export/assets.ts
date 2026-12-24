import { globSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { hex, resolve } from "../src/theme/contrast.ts";
import { definitions, type Theme, valueIn } from "../src/theme/definitions.ts";
import { semanticColors } from "../src/theme/semantic-colors.ts";
import type { Catalog } from "./catalog.ts";
import { type Files, root } from "./files.ts";

const color = new Map(definitions(semanticColors).map((token) => [token.path, token]));

/** A semantic color as an image can hold it. */
function painted(role: string, theme: Theme): string {
  const token = color.get(role);
  if (token === undefined) throw new Error(`No color ${role} to paint with`);
  return hex(resolve(valueIn(token, theme)));
}

/** The images the artifact keeps as uploads, which can't take their colors from the page. */
export function assets({ icons }: Catalog): Files {
  return new Map([
    ...["icon", "favicon"].map(
      (name) =>
        [
          `assets/Logos/friction-${name}.svg`,
          readFileSync(join(root, "brand", `${name}.svg`), "utf8"),
        ] as const,
    ),
    ...scenes(),
    ...Object.entries(icons).map(([name, icon]) => {
      const svg = renderToStaticMarkup(
        createElement(icon, {
          size: 16,
          strokeWidth: 1.8,
          color: painted("text.default", "light"),
        }),
      );
      return [
        `assets/Icons/${fileName(name)}.svg`,
        svg.replaceAll(/ (?:class|aria-hidden)="[^"]*"/gu, ""),
      ] as const;
    }),
  ]);
}

/** Lucide's own name for an icon's file, such as `trash-2` for `Trash2`. */
function fileName(icon: string): string {
  return icon
    .replace(/Icon$/u, "")
    .replaceAll(/(?<=[a-z0-9])(?=[A-Z])|(?<=[a-z])(?=\d)/gu, "-")
    .toLowerCase();
}

/** Each empty view's scene, painted for each theme as its recipe paints it. */
function scenes(): [string, string][] {
  return globSync("src/components/empty/scenes/*.svg", { cwd: root }).flatMap((file) => {
    const scene = readFileSync(join(root, file), "utf8").replaceAll("{id}", "scene");
    return (["light", "dark"] as const).map((theme): [string, string] => [
      `assets/Scenes/${basename(file, ".svg")}-${theme}.svg`,
      scene
        .replaceAll(
          / data-(fill|stroke)="([^"]+)"/gu,
          (_, attribute: string, role: string) =>
            ` ${attribute}="${painted(`illustration.${role}`, theme)}"`,
        )
        .replaceAll(/ data-(?:forced-\w+|hidden)="[^"]*"/gu, ""),
    ]);
  });
}
