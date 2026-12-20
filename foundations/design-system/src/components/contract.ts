import type { AriaRole, ReactNode, Ref } from "react";

/**
 * A Base UI component's props without the ways to restyle it or replace its
 * element. Features arrange components rather than styling them.
 */
export type Contract<Props> = Omit<Props, "className" | "style" | "render">;

/**
 * What a caller can give an element a component renders: its content and
 * semantics, but no presentation.
 */
export interface Semantics {
  children?: ReactNode;
  id?: string;
  role?: AriaRole;
  hidden?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  /** For moving focus or scrolling to the element, such as a page's heading after navigation. */
  ref?: Ref<HTMLElement>;
  /** -1 lets a script focus the element without adding it to the tab order. */
  tabIndex?: -1;
}
