import { createElement } from "react";

import { heading, text } from "../../../styled-system/recipes";
import type { Semantics } from "../contract.ts";

export interface HeadingProps extends Semantics {
  /** Its place in the document outline. */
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
   * `caption` is a small note, such as a hint or a count. `emphasis` lifts a
   * name or figure within a line. `record` sets an identifier or code in
   * IBM Plex Mono.
   */
  variant: "supporting" | "caption" | "emphasis" | "record";
  /** The element: a span within a line by default, or a paragraph. */
  as?: "span" | "p" | "div" | "strong" | "code" | "li";
  /** Sets figures to a fixed width, so counts and durations line up when compared. */
  numeric?: boolean;
}

/** Gives a run of copy a role. Everything else comes from its surroundings. */
export function Text({ as = "span", variant, numeric, ...props }: TextProps) {
  return createElement(as, { ...props, className: text({ variant, numeric }) });
}
