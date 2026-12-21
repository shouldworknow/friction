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
 * Ctrl K. Assistive technologies hear it in words, such as "Command K".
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
