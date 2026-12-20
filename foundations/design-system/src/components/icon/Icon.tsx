import type { LucideIcon } from "lucide-react";

import { icon } from "../../../styled-system/recipes";

export type { LucideIcon };

export interface IconProps {
  icon: LucideIcon;
}

/**
 * Draws a Lucide icon with Friction's size and stroke. Icons only decorate:
 * the text or label beside them carries the meaning.
 */
export function Icon({ icon: Glyph }: IconProps) {
  // A lighter stroke than Lucide's default suits the size and IBM Plex.
  return <Glyph aria-hidden="true" strokeWidth={1.5} className={icon()} />;
}
