import { createElement } from "react";

import { inline, reading, stack } from "../../../styled-system/recipes";
import type { Semantics } from "../contract.ts";
import type { Gap } from "./recipe.ts";

export type { Gap };

// Preflight removes list markers, and WebKit then stops announcing lists as lists.
const listRole = (as: string) => (as === "ul" || as === "ol" ? "list" : undefined);

export interface StackProps extends Semantics {
  /** The element, which owns the semantics: a list takes `li` children. */
  as?: "div" | "section" | "article" | "ul" | "ol";
  /** A step of the spacing scale between children. 0 suits children with their own padding. */
  gap?: Gap;
  /**
   * How children fill the width: `stretch`, the default, for rows such as
   * Findings; `start` to keep a button or link at its natural width.
   */
  align?: "stretch" | "start" | "center" | "end";
}

/**
 * Arranges children vertically, 4 apart by default. Choose the element with
 * `as`; Stack adds no headings or landmarks of its own.
 */
export function Stack({ as = "div", gap = 4, align = "stretch", ...props }: StackProps) {
  return createElement(as, {
    role: listRole(as),
    ...props,
    className: stack({ gap: `${gap}` as const, align }),
  });
}

export interface InlineProps extends Semantics {
  as?: "div" | "ul" | "ol";
  /** A step of the spacing scale between children, horizontally and between lines. */
  gap?: Gap;
  /**
   * How children line up across each line: `start` for a short action beside
   * multiline content, `baseline` for text of different sizes.
   */
  align?: "start" | "center" | "baseline" | "end";
  /** `between` separates context from its action; `end` sets actions at the end. */
  justify?: "start" | "end" | "between";
}

/**
 * Arranges children horizontally, 2 apart by default, and wraps them in
 * reading order when they don't fit. Alignment applies to each line, so check
 * the wrapped result too.
 */
export function Inline({
  as = "div",
  gap = 2,
  align = "center",
  justify = "start",
  ...props
}: InlineProps) {
  return createElement(as, {
    role: listRole(as),
    ...props,
    className: inline({ gap: `${gap}` as const, align, justify }),
  });
}

export interface ReadingProps extends Semantics {
  as?: "div" | "section" | "article";
}

/**
 * Sets prose, such as a Finding's explanation, as Reading text at a
 * comfortable measure. Constrain the prose itself, so the controls and
 * columns around it keep their width.
 */
export function Reading({ as = "div", ...props }: ReadingProps) {
  return createElement(as, { ...props, className: reading() });
}
