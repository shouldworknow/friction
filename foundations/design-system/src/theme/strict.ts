import type { SystemStyleObject } from "../../styled-system/types";

// Panda's define* helpers accept any CSS value. Checking their styles with
// `satisfies` against these types holds them to Friction's tokens, as css() is.

/** A recipe's styles. */
export interface StrictRecipe {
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
  staticCss: ["*"];
}

/** A slot recipe's styles. */
export interface StrictSlotRecipe<Slot extends string> {
  className: string;
  description: string;
  slots: Slot[];
  base: Record<Slot, SystemStyleObject>;
  variants?: Record<string, Record<string, Partial<Record<Slot, SystemStyleObject>>>>;
  /** Styles for a combination of variants, such as a failure shown on a page. */
  compoundVariants?: ({ css: Partial<Record<Slot, SystemStyleObject>> } & Record<
    string,
    string | boolean | Partial<Record<Slot, SystemStyleObject>>
  >)[];
  defaultVariants?: Record<string, string>;
  staticCss: ["*"];
}

/** Global styles, by selector. */
export type StrictGlobalStyles = Record<string, SystemStyleObject>;
