import {
  ArrowBigUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowRightToLine,
  ArrowUp,
  ChevronUp,
  Command,
  CornerDownLeft,
  Delete,
  Option,
} from "lucide-react";

import type { LucideIcon } from "../icon/Icon.tsx";

/** A key's symbol drawn as an icon, turned to face the other way where `mirrored`. */
export interface DrawnKey {
  icon: LucideIcon;
  mirrored?: boolean;
}

// Symbols drawn rather than set in type, which few fonts have, so they sit
// level with the letters beside them.
const drawn: Record<string, DrawnKey> = {
  "⌘": { icon: Command },
  "⇧": { icon: ArrowBigUp },
  "⌥": { icon: Option },
  "⌃": { icon: ChevronUp },
  "↑": { icon: ArrowUp },
  "↓": { icon: ArrowDown },
  "←": { icon: ArrowLeft },
  "→": { icon: ArrowRight },
  "↵": { icon: CornerDownLeft },
  "⇥": { icon: ArrowRightToLine },
  "⌫": { icon: Delete },
  // Forward delete points the other way from backspace.
  "⌦": { icon: Delete, mirrored: true },
};

/** How a key shown as a symbol, such as ⌘, is drawn, or nothing for a key set in type. */
export function drawnKey(key: string): DrawnKey | undefined {
  return Object.hasOwn(drawn, key) ? drawn[key] : undefined;
}
