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
  // A lighter stroke than Lucide's default suits small sizes and IBM Plex.
  return <Glyph aria-hidden="true" strokeWidth={1.5} className={icon({ size: `${size}` })} />;
}
