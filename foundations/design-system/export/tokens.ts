import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { colors } from "../src/theme/colors.ts";
import { decorative, named, requirements } from "../src/theme/contrast-requirements.ts";
import { resolve } from "../src/theme/contrast.ts";
import { type Definition, definitions, valueIn } from "../src/theme/definitions.ts";
import { opacities, shadows } from "../src/theme/materials.ts";
import { scales } from "../src/theme/scales.ts";
import { semanticColors } from "../src/theme/semantic-colors.ts";
import { textStyles, typography } from "../src/theme/typography.ts";
import { type Files, root } from "./files.ts";

interface Token {
  name: string;
  value: string | { light: string; dark: string };
  usage: string;
}

/** A token's name in the export, such as `surface-page` for `surface.page`. */
export function exportedName(path: string): string {
  return path
    .replaceAll(".", "-")
    .replaceAll(/([a-z])([A-Z])/gu, "$1-$2")
    .toLowerCase();
}

/** What each color holds against others, in the words of someone choosing one. */
function contrast(path: string): string {
  const covers = (names: string[]) => named(names).some((role) => role.path === path);
  if (covers(decorative)) return "Separates or decorates, so carries no contrast guarantee.";
  const held = requirements
    .filter(({ foreground }) => covers(foreground))
    .flatMap(({ background, minimum, besideWash = true }) =>
      background.map((name) => ({ name, minimum, besideWash })),
    );
  return [...new Set(held.map(({ minimum }) => minimum))]
    .map((minimum) => {
      const grounds = held.filter((other) => other.minimum === minimum);
      const within = ({ name }: { name: string }) =>
        grounds.some((group) => name.startsWith(`${group.name}.`));
      const names = grounds.filter((each) => !within(each)).map(ground);
      return `Holds ${minimum}:1 on ${list([...new Set(names)])}.`;
    })
    .join(" ");
}

/** A color to show something on, or a group of them, such as "every surface". */
function ground({ name, besideWash }: { name: string; besideWash: boolean }): string {
  const exported = exportedName(name);
  if (named([name]).some(({ path }) => path === name)) return exported;
  return `every ${exported}${besideWash ? "" : " that isn't hovered"}`;
}

const list = (items: string[]) =>
  new Intl.ListFormat("en-GB", { type: "conjunction" }).format(items);

const wash = /^color-mix\(in srgb, (\{colors\..+\}) (\d+)%, transparent\)$/u;

/** A semantic color's value as another color's name, or its own color for a wash. */
function colorValue(value: string): string {
  const [, washed, share] = wash.exec(value) ?? [];
  if (washed !== undefined) return resolve(washed).replace(")", ` / ${Number(share) / 100})`);
  return value.replace(/^\{colors\.(.+)\}$/u, (_, path: string) => `{${exportedName(path)}}`);
}

const [dim = { path: "", description: "", values: new Map() }] = definitions(opacities);

function semanticColor(definition: Definition): Token {
  const name = exportedName(definition.path);
  const [light, dark] = [valueIn(definition, "light"), valueIn(definition, "dark")];
  const [, share] = /(\d+)%, transparent/u.exec(light) ?? [];
  const usage = [
    definition.description,
    contrast(definition.path),
    share && `A ${share}% wash of the text color, written here as its alpha.`,
    // The code keeps it as a token of its own, which this format can't theme.
    definition.path === dim.path &&
      `Paint it at ${valueIn(dim, "light")} opacity in light and ${valueIn(dim, "dark")} in dark.`,
  ];
  return {
    name,
    value: { light: colorValue(light), dark: colorValue(dark) },
    usage: usage.filter(Boolean).join(" "),
  };
}

function primitiveColor({ path, values }: Definition): Token[] {
  const value = values.get("base") ?? "";
  // Such as white and transparent, which need no name of their own.
  if (!value.startsWith("oklch(")) return [];
  return [{ name: exportedName(path), value, usage: "Primitive. Use a semantic color instead." }];
}

// Worked out from other tokens, or from the text or window around it, so only
// the stylesheet can hold it.
const computed = /calc|\{|lh$|dvh/u;

/** A scale's tokens, such as `spacing-4`. */
function scale(category: keyof typeof scales): Token[] {
  return definitions(scales[category]).flatMap(({ path, description, values }) => {
    const value = values.get("base") ?? "";
    const name = exportedName(`${category}.${path}`);
    return computed.test(value) ? [] : [{ name, value, usage: description }];
  });
}

const samples: { [role: string]: string } = {
  interface: "Finished in 18 steps",
  label: "Name of the comparison",
  reading: "The search returned a match from another account, and nothing in the response said so.",
  heading: "Agents retry a failed export without reading why",
  record: 'POST /v1/exports 403 {"error":"insufficient_scope"}',
};

const typeValues = new Map(
  definitions(typography).map(({ path, values }) => [path, values.get("base")]),
);

/** The value a text style takes from the type tokens. */
function typeValue({ path, values }: Definition, property: string): string {
  const name = `${property}s.${values.get(property)}`;
  const value = typeValues.get(name);
  if (value === undefined) throw new Error(`The text style ${path} has no ${name} to export`);
  return value;
}

/** Text styles named by a role and a size in pixels, such as `interface-14`. */
function typeGroup(role: string) {
  const sample = samples[role];
  if (sample === undefined) throw new Error(`Add a sample of ${role} to export/tokens.ts`);
  const ofRole = definitions(textStyles).filter(({ path }) => path.startsWith(`${role}.`));
  const [family] = new Set(ofRole.map(({ values }) => values.get("fontFamily")));
  const name = role.charAt(0).toUpperCase() + role.slice(1);
  return {
    name,
    family,
    styles: ofRole.map((style) => ({
      name: exportedName(style.path),
      fontSize: typeValue(style, "fontSize"),
      lineHeight: Number(typeValue(style, "lineHeight")),
      fontWeight: Number(typeValue(style, "fontWeight")),
      ...(style.values.has("letterSpacing") && {
        letterSpacing: typeValue(style, "letterSpacing"),
      }),
      sample,
      usage: `${style.description} \`${style.path}\` in the code.`,
    })),
  };
}

const require = createRequire(import.meta.url);
const face =
  /font-family: '([^']+)'.*?font-style: (\w+).*?font-weight: ([\d ]+);.*?url\(\.\/files\/([^)]+\.woff2)\).*?unicode-range: ([^;]+);/gsu;

/** Every font file the package's own stylesheets load, a subset of characters each. */
function fonts() {
  const imports = readFileSync(join(root, "src/fonts.ts"), "utf8").matchAll(/import "(.+)";/gu);
  return [...imports].flatMap(([, imported = ""]) => {
    const path = require.resolve(imported);
    return [...readFileSync(path, "utf8").matchAll(face)].map(
      ([, family, style, weight, file = "", range = ""]) => ({
        source: join(dirname(path), "files", file),
        font: {
          family,
          file: `fonts/${file}`,
          weight,
          style,
          unicodeRange: range.replaceAll(/,\s*/gu, ", "),
        },
      }),
    );
  });
}

const quoted = (stack: string) => stack.replaceAll("'", '"');

/** The tokens as the design system artifact describes them. */
export function tokens() {
  return {
    name: "Friction",
    version: 1,
    color: {
      themes: [
        { id: "light", name: "Light" },
        { id: "dark", name: "Dark" },
      ],
      tokens: [
        ...definitions(semanticColors).map(semanticColor),
        ...definitions(colors).flatMap(primitiveColor),
      ],
    },
    type: {
      fonts: fonts().map(({ font }) => font),
      families: {
        sans: quoted(typography.fonts.sans.value),
        mono: quoted(typography.fonts.mono.value),
      },
      groups: Object.keys(textStyles).map(typeGroup),
    },
    spacing: { tokens: scale("spacing") },
    radius: { tokens: scale("radii") },
    shadow: {
      tokens: definitions(shadows).map((definition) => ({
        name: exportedName(`shadows.${definition.path}`),
        value: { light: valueIn(definition, "light"), dark: valueIn(definition, "dark") },
        usage: definition.description,
      })),
    },
    sizes: { tokens: scale("sizes") },
    borderWidths: { tokens: scale("borderWidths") },
    opacity: { tokens: scale("opacity") },
    durations: { tokens: scale("durations") },
    easings: { tokens: scale("easings") },
    zIndex: { tokens: scale("zIndex") },
  };
}

type Tokens = ReturnType<typeof tokens>;

/** Every token but the text styles, across the families. */
export function everyToken(all: Tokens): Token[] {
  return Object.values(all).flatMap((family) =>
    typeof family === "object" && "tokens" in family ? family.tokens : [],
  );
}

/** The font files the tokens name, with their license. */
export function fontFiles(): Files {
  const license = join(root, "node_modules/@fontsource/ibm-plex-sans/LICENSE");
  return new Map([
    ...fonts().map(({ source, font }) => [`project/${font.file}`, readFileSync(source)] as const),
    ["project/fonts/LICENSE-IBM-Plex.txt", readFileSync(license)],
  ]);
}

/** The tokens as a stylesheet, as the artifact's page writes them. */
export function stylesheet(all: Tokens): string {
  const declare = (theme: "light" | "dark") =>
    everyToken(all)
      .map(({ name, value }) => {
        const themed = typeof value === "string" ? value : value[theme];
        return `--${name}:${themed.replace(/^\{(.+)\}$/u, "var(--$1)")};`;
      })
      .join("");
  const families = Object.entries(all.type.families).map(
    ([key, value]) => `--font-${key}:${value};`,
  );
  const faces = all.type.fonts.map(
    ({ family: name, file, weight, style, unicodeRange }) =>
      `@font-face{font-family:"${name}";src:url("/project/${file}");font-weight:${weight};font-style:${style};unicode-range:${unicodeRange}}`,
  );
  return `:root,[data-theme="light"]{${declare("light")}${families.join("")}}[data-theme="dark"]{${declare("dark")}}${faces.join("")}`;
}
