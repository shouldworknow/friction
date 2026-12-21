import { createElement } from "react";

import { heading, text } from "../../../styled-system/recipes";
import type { Semantics } from "../contract.ts";

export interface HeadingProps extends Semantics {
  level: 1 | 2 | 3 | 4;
  /** Its text style's size in pixels, when it should differ from the level's. */
  size?: 25 | 20 | 16 | 14;
}

const sizes = { 1: 25, 2: 20, 3: 16, 4: 14 } as const;

/**
 * A heading. The level keeps the outline meaningful; the size follows from it
 * unless the heading needs to look more or less prominent, such as a dialog's
 * title.
 */
export function Heading({ level, size = sizes[level], ...props }: HeadingProps) {
  return createElement(`h${level}`, { ...props, className: heading({ size: `${size}` as const }) });
}

export interface TextProps extends Semantics {
  /**
   * Its role. `supporting` is secondary information, such as a description.
   * `caption` is a small note, such as a hint or where Evidence came from.
   * `emphasis` lifts a name or figure within a line. `record` sets an
   * identifier or code in IBM Plex Mono.
   */
  variant: "supporting" | "caption" | "emphasis" | "record";
  as?: "span" | "p" | "div" | "strong" | "code" | "li";
  /** Sets figures to a fixed width, so they line up when compared, such as a score. */
  numeric?: boolean;
}

/**
 * Gives text a role. Everything else comes from its surroundings.
 *
 * ## When to use
 *
 * - **Supporting** for secondary information, such as a description.
 * - **Caption** for a small note, such as a hint or where Evidence came from.
 * - **Emphasis** to lift a name or figure within a line.
 * - **Record** for an identifier or code, such as a tool's name, in IBM Plex
 *   Mono.
 * - **Numeric** for figures that `Count` and `Duration` don't format, such as
 *   a score, or "4 of 5 Runs" within a sentence, set to a fixed width so they
 *   line up when compared.
 * - A `Heading` to name a section, at the level that keeps the outline
 *   meaningful. Its size follows from its level; set `size` when it should
 *   look more or less prominent, such as a dialog's title.
 *
 * ## Avoid
 *
 * - Prose, such as a Finding's explanation: set it in `Reading`.
 * - A count, a length of time or a moment: use `Count`, `Duration` or
 *   `Time`, which format it.
 * - Choosing a heading's level for its size: set its `size` instead.
 *
 * ## Accessibility
 *
 * - A variant changes only how text looks. Choose the element with `as`
 *   where it carries meaning, such as `code` for code.
 * - Forced colors set all text alike, so supporting text relies on its
 *   wording.
 * - A heading's level, not its size, places it in the page's outline.
 */
export function Text({ as = "span", variant, numeric, ...props }: TextProps) {
  return createElement(as, { ...props, className: text({ variant, numeric }) });
}
