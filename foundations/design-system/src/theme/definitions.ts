/** A token from a Panda token definition. */
export interface Definition {
  /** Its path, such as `text.muted`. */
  path: string;
  description: string;
  /** Its value under each condition, with `base` as the default. */
  values: ReadonlyMap<string, string>;
}

/** Every token in a Panda token definition, such as `defineTokens.colors(…)`. */
export function definitions(tree: object, prefix = ""): Definition[] {
  return Object.entries(tree).flatMap(([key, node]: [string, unknown]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof node !== "object" || node === null) return [];
    if (!("value" in node)) return definitions(node, path);
    return [{ path, description: describe(node), values: conditions(node.value) }];
  });
}

/** The condition each theme's value sits under in a semantic token. */
export const themes = { light: "base", dark: "_dark" } as const;
export type Theme = keyof typeof themes;

/** The value a semantic token defines for a theme. */
export function valueIn({ path, values }: Definition, theme: Theme): string {
  const value = values.get(themes[theme]);
  if (value === undefined) throw new Error(`${path} defines no ${theme} value`);
  return value;
}

function describe(node: object): string {
  return "description" in node && typeof node.description === "string" ? node.description : "";
}

function conditions(value: unknown): ReadonlyMap<string, string> {
  if (typeof value === "string") return new Map([["base", value]]);
  if (typeof value !== "object" || value === null) return new Map();
  return new Map(
    Object.entries(value).filter(
      (entry: [string, unknown]): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}
