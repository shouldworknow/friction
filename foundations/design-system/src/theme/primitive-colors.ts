import { colors } from "./colors.ts";
import { definitions } from "./definitions.ts";

/** Every primitive color by name, such as `gray.dark.12`, with its OKLCH value. */
export const primitiveColors: ReadonlyMap<string, string> = new Map(
  definitions(colors).flatMap(({ path, values }): [string, string][] => {
    const value = values.get("base");
    return value === undefined ? [] : [[path, value]];
  }),
);

/** The color a token reference names, such as `gray.dark.12` for `{colors.gray.dark.12}`. */
export function referencedColor(text: string): string | undefined {
  return /^\{colors\.(.+)\}$/u.exec(text)?.[1];
}
