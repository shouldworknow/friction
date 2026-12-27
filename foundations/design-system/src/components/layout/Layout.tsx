import { createElement } from "react";

import { column, inline, reading, stack } from "../../../styled-system/recipes";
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
   * How children fill the width: `stretch` for rows such as findings, `start`
   * to keep a button or link at its natural width.
   */
  align?: "stretch" | "start" | "center" | "end";
}

/**
 * Arranges components into a view: `Stack` vertically, `Inline` side by side,
 * `Column` centered and `Reading` as prose. Features write styles only for arrangements these
 * can't express.
 *
 * ## When to use
 *
 * - **`Stack`** for a vertical flow, such as a list of findings. Keep an
 *   action after content at its natural width with `align="start"`.
 * - **`Inline`** for things side by side, such as context and its action,
 *   separated with `justify="between"`. They wrap when they don't fit.
 * - **`Column`** for a page that holds one form, so its fields stay together
 *   on a wide screen.
 * - **`Reading`** for prose, such as a finding's explanation, at a
 *   comfortable measure.
 *
 * Space children with a step of the spacing scale, as `gap`; 0 suits children
 * with their own padding.
 *
 * ## Avoid
 *
 * - Values to compare across rows: use a `Table`.
 * - Labelled values that describe one thing: use `Properties`.
 * - Setting a whole view in `Reading`: constrain the prose itself, so the
 *   controls and columns around it keep their width.
 *
 * ## Accessibility
 *
 * - The element chosen with `as` owns the semantics; none of them adds
 *   headings or landmarks of its own. A list takes `li` children, and stays a
 *   list for assistive technologies without its markers.
 * - `Inline` wraps children in reading order, so the order people see is the
 *   order they're read and focused in. Alignment applies to each line, so
 *   check the wrapped result too.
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
 * Arranges children horizontally, and wraps them in reading order when they
 * don't fit. Alignment applies to each line, so check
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

export interface ColumnProps extends Semantics {
  as?: "div" | "section";
}

/**
 * Centers what fills a page on its own, such as a form that starts an
 * investigation, at a width that keeps its fields together.
 */
export function Column({ as = "div", ...props }: ColumnProps) {
  return createElement(as, { ...props, className: column() });
}

export interface ReadingProps extends Semantics {
  as?: "div" | "section" | "article";
}

/**
 * Sets prose, such as a finding's explanation, as Reading text at a
 * comfortable measure. Constrain the prose itself, so the controls and
 * columns around it keep their width.
 */
export function Reading({ as = "div", ...props }: ReadingProps) {
  return createElement(as, { ...props, className: reading() });
}
