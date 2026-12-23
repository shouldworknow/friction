import { shortcut } from "../../../styled-system/recipes";
import { useApple } from "../client.ts";
import { Icon } from "../icon/Icon.tsx";
import { drawnKey } from "./drawn.ts";
import { shortcutKeys, spokenShortcut } from "./format.ts";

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
 * A keyboard shortcut, as the person's platform shows it, in plain keys
 * beside what it does, such as ⌘K or Ctrl K.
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
  return <Keys keys={keys} decorative={decorative} capped={false} />;
}

/**
 * A shortcut on a cap of its own, as the list of shortcuts shows each, muted
 * and said to be off while it doesn't work, such as a single key a person
 * turned off.
 */
export function ShortcutCap({ keys, off = false }: { keys: string; off?: boolean }) {
  return <Keys keys={keys} decorative={false} capped off={off} />;
}

interface KeysProps extends ShortcutProps {
  capped: boolean;
  off?: boolean;
}

function Keys({ keys, decorative, capped, off = false }: KeysProps) {
  const mac = useApple();
  const styles = shortcut({ capped, off });
  const shown = (
    <span aria-hidden className={styles.keys}>
      {shortcutKeys(keys, mac).map((key) => {
        const symbol = drawnKey(key);
        return (
          <kbd key={key} data-mirrored={symbol?.mirrored} className={styles.key}>
            {symbol ? <Icon icon={symbol.icon} size={12} /> : key}
          </kbd>
        );
      })}
    </span>
  );
  return (
    <kbd className={styles.root}>
      {shown}
      {!decorative && (
        <span className={styles.spoken}>{`${spokenShortcut(keys, mac)}${off ? ", off" : ""}`}</span>
      )}
    </kbd>
  );
}
