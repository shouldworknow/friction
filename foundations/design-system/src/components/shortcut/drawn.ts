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

interface DrawnKey {
  icon: LucideIcon;
  mirrored?: boolean;
}

// Few fonts have these symbols, and set in type they don't sit level with letters.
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
  "⌦": { icon: Delete, mirrored: true },
};

export function drawnKey(key: string): DrawnKey | undefined {
  return Object.hasOwn(drawn, key) ? drawn[key] : undefined;
}
