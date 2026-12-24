import { globSync } from "node:fs";
import { basename } from "node:path";
import type { ComponentType } from "react";
import type * as Lucide from "lucide-react";
import { runnerImport } from "vite-plus";

import type * as DesignSystem from "../src/index.ts";
import { root } from "./files.ts";
import { iconModule, modules } from "./modules.ts";

type Part = ComponentType<never>;

interface Story {
  name?: string;
  tags?: string[];
}

interface Meta {
  title: string;
  component: Part;
  subcomponents?: { [name: string]: Part };
}

/** A module of stories: its meta by default, and a story by each other name. */
type StoryFile = { default: Meta } & { [story: string]: Story };

interface Loaded {
  Friction: typeof DesignSystem;
  icons: { [name: string]: Lucide.LucideIcon };
  stories: { [path: string]: StoryFile };
  storybook: { storySorts: { order: (string | string[])[] }[] };
}

/** A family of components that the design system shows together, from one file of stories. */
export interface Card {
  /** The component's name, or the file's where it shows several. */
  name: string;
  /** What it's for, such as "Forms", from its stories' title. */
  group: string;
  /** The public exports it shows, its main component's first. */
  members: string[];
  /** Its stories' file, from the package. */
  file: string;
  /** The stories on its docs page, by export name, with the words that name them. */
  stories: ReadonlyMap<string, string>;
}

export interface Catalog {
  cards: Card[];
  /** The names that code can import from the design system. */
  exports: string[];
  icons: Loaded["icons"];
}

/** Reads the components, stories and icons from the code itself. */
export async function catalog(): Promise<Catalog> {
  const files = globSync("src/**/*.stories.tsx", { cwd: root }).toSorted();
  const { module } = await runnerImport<Loaded>("virtual:catalog", {
    configFile: false,
    root,
    logLevel: "warn",
    plugins: [
      modules({
        "virtual:catalog": [
          `export * as Friction from "/src/index.ts";`,
          `export * as icons from "virtual:icons";`,
          `export { default as storybook } from "/.storybook/main.ts";`,
          ...files.map((file, index) => `import * as stories${index} from "/${file}";`),
          `export const stories = {${files.map((file, index) => `"${file}": stories${index}`).join()}};`,
        ].join("\n"),
        "virtual:icons": iconModule(),
      }),
    ],
  });
  // Storybook lists groups by what they're for, and those it doesn't name last.
  const order = module.storybook.storySorts.flatMap((sort) => sort.order.flat());
  const position = ({ group }: Card) =>
    order.includes(group) ? order.indexOf(group) : order.length;
  return {
    exports: Object.keys(module.Friction),
    icons: module.icons,
    cards: Object.entries(module.stories)
      .flatMap(([file, stories]) => card(file, stories, module.Friction))
      .toSorted((one, other) => position(one) - position(other)),
  };
}

function card(file: string, { default: meta, ...stories }: StoryFile, Friction: object): Card[] {
  const parts = [meta.component, ...Object.values(meta.subcomponents ?? {})];
  const members = [...new Set(parts.map((part) => exportOf(part, Friction)))].filter(
    (name) => name !== undefined,
  );
  const [section = "", group = section] = meta.title.split("/");
  // Internal components show through the ones that use them. Of the pages on
  // foundations, the tokens already say what the rest do.
  if (members.length === 0 && !/^Foundations\/(Icons|Materials)$/u.test(meta.title)) return [];
  const stem = basename(file, ".stories.tsx");
  return [
    {
      name: members.length === 1 ? (members[0] ?? stem) : stem,
      group: section === "Components" ? group : section,
      members,
      file,
      stories: new Map(
        Object.entries(stories)
          .filter(([, story]) => !story.tags?.includes("!autodocs"))
          .map(([key, story]) => [key, story.name ?? sentence(key)]),
      ),
    },
  ];
}

/** The export a component is, or is a part of, such as `Dialog` for `Dialog.Root`. */
function exportOf(part: Part, Friction: object): string | undefined {
  return Object.entries(Friction).find(
    ([, value]: [string, unknown]) =>
      value === part ||
      (typeof value === "object" && value !== null && Object.values(value).includes(part)),
  )?.[0];
}

/** Words for a story's export name, such as "With icon" for `WithIcon`. */
function sentence(name: string): string {
  const words = name.replaceAll(/([a-z])([A-Z])/gu, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
