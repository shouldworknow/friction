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

import { shortcut } from "../../../styled-system/recipes";
import { useApple } from "../client.ts";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";
import { shortcutKeys, spokenShortcut } from "./format.ts";

const styles = shortcut();

// Symbols drawn rather than set in type, which few fonts have, so they sit
// level with the letters beside them.
const drawn: Record<string, LucideIcon> = {
  "⌘": Command,
  "⇧": ArrowBigUp,
  "⌥": Option,
  "⌃": ChevronUp,
  "↑": ArrowUp,
  "↓": ArrowDown,
  "←": ArrowLeft,
  "→": ArrowRight,
  "↵": CornerDownLeft,
  "⇥": ArrowRightToLine,
  "⌫": Delete,
};

export interface ShortcutProps {
  /** The keys, such as "Mod+K": `Mod` is ⌘ on Apple's platforms and Ctrl elsewhere. */
  keys: string;
  /**
   * Whether it only repeats a shortcut its control carries for assistive
   * technologies, through `aria-keyshortcuts`, so they needn't hear it twice.
   */
  decorative?: boolean;
}

/**
 * A keyboard shortcut, as the person's platform shows it, each key on a cap
 * of its own, such as ⌘ K or Ctrl K.
 *
 * ## When to use
 *
 * - Showing a shortcut's keys where a control doesn't show them itself.
 *   Write them once, such as "Mod+K": `Mod` is ⌘ on Apple's platforms and
 *   Ctrl elsewhere, and the modifiers follow each platform's order.
 * - **Decorative** beside a control that carries its shortcut itself, through
 *   `aria-keyshortcuts`, so assistive technologies don't hear it twice.
 *
 * ## Avoid
 *
 * - Showing the shortcut of an icon-only button or a menu item: give the
 *   `Button` or `Menu.Item` its `shortcut`, which shows the keys and
 *   announces them with its name.
 * - Naming a modifier any other way, such as "Ctrl": use Mod, Control, Alt,
 *   Shift or Meta. Any other throws, rather than be dropped.
 *
 * ## Accessibility
 *
 * - Assistive technologies hear the keys in words, such as "Command K", in
 *   place of the symbols shown.
 * - A decorative shortcut is hidden from them.
 */
export function Shortcut({ keys, decorative = false }: ShortcutProps) {
  const mac = useApple();
  const caps = (
    <span aria-hidden className={styles.keys}>
      {shortcutKeys(keys, mac).map((key) => {
        const symbol = drawn[key];
        return (
          <kbd key={key} className={styles.key}>
            {symbol ? <Icon icon={symbol} size={12} /> : key}
          </kbd>
        );
      })}
    </span>
  );
  return (
    <kbd className={styles.root}>
      {caps}
      {!decorative && <span className={styles.spoken}>{spokenShortcut(keys, mac)}</span>}
    </kbd>
  );
}
