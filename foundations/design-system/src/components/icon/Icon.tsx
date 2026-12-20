import type { LucideIcon } from "lucide-react";

import { icon } from "../../../styled-system/recipes";

export type { LucideIcon };

export interface IconProps {
  icon: LucideIcon;
  /** 12 suits the small text of a badge. */
  size?: 16 | 12;
  /**
   * Names the icon where its meaning isn't in the words beside it, such as a
   * notice's tone. Without one, the icon is hidden from assistive technologies.
   */
  label?: string;
}

/**
 * Draws a Lucide icon with Friction's size and stroke. Icons decorate: the
 * text beside them carries the meaning, unless the icon has a label.
 */
export function Icon({ icon: Glyph, size = 16, label }: IconProps) {
  const semantics = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  // Lucide draws on a 24-unit grid, so this stroke is one pixel at either
  // size: lighter than Lucide's default, which suits small sizes and IBM Plex.
  return <Glyph {...semantics} strokeWidth={24 / size} className={icon({ size: `${size}` })} />;
}
