import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSync } from "vite-plus";

import type { Card, Catalog } from "./catalog.ts";
import { type Files, root } from "./files.ts";

/** A top-level declaration: its code, and the comment that describes it. */
interface Declared {
  code: string;
  doc: string;
}

/** The declarations at the top of a module, by name. */
function declared(file: string, source: string): ReadonlyMap<string, Declared> {
  const { program, comments } = parseSync(file, source);
  return new Map(
    program.body.flatMap((statement) => {
      const declaration =
        statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
      const name = declaration ? nameOf(declaration) : undefined;
      if (name === undefined) return [];
      const above = comments.findLast(({ end }) => end <= statement.start);
      const describes = above && source.slice(above.end, statement.start).trim() === "";
      return [
        [
          name,
          {
            code: source.slice(statement.start, statement.end),
            doc: describes ? plain(above.value) : "",
          },
        ] as const,
      ];
    }),
  );
}

type Statement = ReturnType<typeof parseSync>["program"]["body"][number];

function nameOf(statement: Statement): string | undefined {
  if (statement.type === "VariableDeclaration") {
    const id = statement.declarations[0]?.id;
    return id?.type === "Identifier" ? id.name : undefined;
  }
  return "id" in statement && statement.id !== null && "name" in statement.id
    ? statement.id.name
    : undefined;
}

/** A doc comment's text, without its stars. */
function plain(comment: string): string {
  return comment.replaceAll(/^ *\*+ ?/gmu, "").trim();
}

/** Each component's guide: its description, an example and its types, all from the code. */
export function guides({ cards }: Catalog, types: string): Files {
  const declarations = declared("index.d.ts", types);
  const quote = examples();
  return new Map(
    cards
      .filter(({ members }) => members.length > 0)
      .map((card) => [
        `project/components/${card.name}/README.md`,
        guide(card, declarations, quote(card.name)),
      ]),
  );
}

function guide(card: Card, declarations: ReadonlyMap<string, Declared>, example: string): string {
  const describe = (member: string) => description(member, declarations);
  const family = familyDescription(card);
  const [main = "", ...rest] = card.members;
  const others = family === undefined ? rest : card.members;
  const sections = [
    `# ${card.name}`,
    family ?? describe(main),
    `## Example\n\n\`\`\`jsx\n${example}\n\`\`\``,
    ...others.map((name) => `## ${name}\n\n${describe(name).replaceAll(/^## /gmu, "### ")}`),
    `## Types\n\n\`\`\`ts\n${signatures(card.members, declarations)}\n\`\`\``,
  ];
  return `${sections.join("\n\n")}\n`;
}

/** What a family says about itself above its stories, such as the figures. */
function familyDescription({ file }: Card): string | undefined {
  const doc = declared(file, readFileSync(join(root, file), "utf8")).get("meta")?.doc;
  return doc === "" ? undefined : doc;
}

/** The names a declaration may go by, since the bundler renames what a global also names. */
const find = (name: string, declarations: ReadonlyMap<string, Declared>) =>
  declarations.has(name) ? name : `${name}$1`;

/** What a component is and when to use it, which its root says for a compound one. */
function description(name: string, declarations: ReadonlyMap<string, Declared>): string {
  const doc = [`${name}Root`, find(name, declarations)]
    .map((described) => declarations.get(described)?.doc)
    .find(Boolean);
  if (doc === undefined) throw new Error(`Describe ${name} in a comment above it, for its guide`);
  return doc;
}

/** Types a component and the hooks its guidance mentions take, up to another component's. */
function signatures(members: string[], declarations: ReadonlyMap<string, Declared>): string {
  const guidance = members.map((name) => description(name, declarations));
  const hooks = [...guidance.join().matchAll(/`(use[A-Z]\w+)/gu)].map(([, name = ""]) => name);
  const found = new Set(
    [...members, ...hooks.filter((name) => declarations.has(name))].map((name) =>
      find(name, declarations),
    ),
  );
  // The set grows as it's read, so what a type mentions follows it.
  for (const name of found) {
    const code = declarations.get(name)?.code.replaceAll(/\/\*[\s\S]*?\*\//gu, "") ?? "";
    for (const [mentioned] of code.matchAll(
      /(?<![.\w$])(?:[A-Z]|(?<=typeof )[a-z])[\w$]*(?![\w$]|\??:)/gu,
    )) {
      const own = members.some((member) => mentioned.startsWith(member));
      if (declarations.has(mentioned) && (own || !mentioned.endsWith("Props"))) {
        found.add(mentioned);
      }
    }
  }
  return [...found]
    .map((name) => {
      const { code = "", doc = "" } = declarations.get(name) ?? {};
      return doc === "" || guidance.includes(doc) ? code : `${comment(doc)}\n${code}`;
    })
    .join("\n\n")
    .replaceAll(/(?<=\w)\$\d+\b/gu, "");
}

const comment = (text: string) =>
  ["/**", ...text.split("\n").map((line) => ` * ${line}`.trimEnd()), " */"].join("\n");

/** Quotes a component's example as it's written, after the components it defines. */
function examples(): (card: string) => string {
  const file = join(import.meta.dirname, "examples.tsx");
  const source = readFileSync(file, "utf8");
  const helpers = declared(file, source);
  const quoted = new Map(
    [...source.matchAll(/^ {2}(\w+): (?:\(\n([\s\S]*?)\n {2}\)|(<.*>)),$/gmu)].map(
      ([, card = "", block, line]) => [card, block?.replaceAll(/^ {4}/gmu, "") ?? line ?? ""],
    ),
  );
  return (card) => {
    const example = quoted.get(card);
    if (example === undefined) throw new Error(`Add an example of ${card} to export/examples.tsx`);
    const uses = [...helpers].filter(([name]) => example.includes(`<${name} `));
    return [...uses.map(([, { code }]) => code), example].join("\n\n");
  };
}

/** The types without the guidance, which each component's guide holds. */
export function withoutGuidance(types: string): string {
  return types.replaceAll(/\n \*\n \* ## (?:(?!\*\/)[\s\S])*\*\//gu, "\n */");
}
