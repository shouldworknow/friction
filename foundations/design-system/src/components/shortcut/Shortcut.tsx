import { shortcut } from "../../../styled-system/recipes";
import { useApple } from "../client.ts";
import { shortcutLabel, spokenShortcut } from "./format.ts";

const styles = shortcut();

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
 * A keyboard shortcut, as the person's platform shows it, such as ⌘K or
 * Ctrl K.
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
  const label = shortcutLabel(keys, mac);
  if (decorative) {
    return (
      <kbd aria-hidden className={styles.root}>
        {label}
      </kbd>
    );
  }
  return (
    <kbd className={styles.root}>
      <span aria-hidden>{label}</span>
      <span className={styles.spoken}>{spokenShortcut(keys, mac)}</span>
    </kbd>
  );
}
