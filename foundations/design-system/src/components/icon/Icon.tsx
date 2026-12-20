import type { LucideIcon } from "lucide-react";

import { icon } from "../../../styled-system/recipes";

export type { LucideIcon };

export interface IconProps {
  icon: LucideIcon;
  /** 12 suits the small text of a badge. */
  size?: 16 | 12;
}

/**
 * Draws a Lucide icon with Friction's size and stroke. Icons only decorate:
 * the text or label beside them carries the meaning.
 */
export function Icon({ icon: Glyph, size = 16 }: IconProps) {
  // Lucide draws on a 24-unit grid, so this stroke is one pixel at either
  // size: lighter than Lucide's default, which suits small sizes and IBM Plex.
  return <Glyph aria-hidden="true" strokeWidth={24 / size} className={icon({ size: `${size}` })} />;
}
