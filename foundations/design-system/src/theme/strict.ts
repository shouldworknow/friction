import {
  defineRecipe,
  defineSlotRecipe,
  type RecipeConfig,
  type SlotRecipeConfig,
} from "@pandacss/dev";

import type { SystemStyleObject } from "../../styled-system/types";

// Panda's define* helpers accept any CSS value, where these accept only Friction's tokens.

interface StrictRecipe {
  className: string;
  description: string;
  base: SystemStyleObject;
  variants?: Record<string, Record<string, SystemStyleObject>>;
  /** Styles for a combination of variants, such as a plain button with an icon alone. */
  compoundVariants?: ({ css: SystemStyleObject } & Record<
    string,
    string | boolean | SystemStyleObject
  >)[];
  defaultVariants?: Record<string, string>;
}

interface StrictSlotRecipe<Slot extends string> {
  className: string;
  description: string;
  slots: readonly Slot[];
  base: Record<Slot, SystemStyleObject>;
  variants?: Record<string, Record<string, Partial<Record<Slot, SystemStyleObject>>>>;
  /** Styles for a combination of variants, such as a failure shown on a page. */
  compoundVariants?: ({ css: Partial<Record<Slot, SystemStyleObject>> } & Record<
    string,
    string | boolean | Partial<Record<Slot, SystemStyleObject>>
  >)[];
  defaultVariants?: Record<string, string>;
}

export type StrictGlobalStyles = Record<string, SystemStyleObject>;

// TypeScript can't see that these styles are narrower than Panda's, across their index signatures.

/**
 * A recipe held to Friction's tokens, with CSS for every variant, so a
 * variant chosen at run time, such as from a prop, always has its styles.
 */
export const defineStrictRecipe = (recipe: StrictRecipe) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- checked as a StrictRecipe
  defineRecipe({ ...recipe, staticCss: ["*"] } as RecipeConfig);

/**
 * A slot recipe held to Friction's tokens, with CSS for every variant. Its
 * slots are those it lists, which its base styles each.
 */
export const defineStrictSlotRecipe = <const Slot extends string>(
  recipe: StrictSlotRecipe<NoInfer<Slot>> & { slots: readonly Slot[] },
) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- checked as a StrictSlotRecipe
  defineSlotRecipe({ ...recipe, staticCss: ["*"] } as SlotRecipeConfig);
