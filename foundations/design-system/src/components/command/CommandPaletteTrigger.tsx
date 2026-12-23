import { Search as SearchIcon } from "lucide-react";
import { use } from "react";

import { sidebarButton } from "../../../styled-system/recipes";
import { useApple } from "../client.ts";
import { Icon } from "../icon/Icon.tsx";
import { InRail } from "../shell/rail.ts";
import { ariaKeyShortcuts } from "../shortcut/format.ts";
import { Shortcut } from "../shortcut/Shortcut.tsx";
import { useShortcut } from "../shortcut/ShortcutProvider.tsx";
import { Tooltip } from "../tooltip/Tooltip.tsx";

export interface CommandPaletteTriggerProps {
  /** Opens the command palette, from the button or its keyboard shortcut. */
  onOpen: () => void;
}

const keys = "Mod+K";

/**
 * Opens a `CommandPalette`: a row named "Search" in the sidebar, and ⌘K, or
 * Ctrl K beyond Apple's platforms, from anywhere on the page.
 *
 * ## When to use
 *
 * - Once, in `Shell.Sidebar`'s header, beneath the workspace, opening the
 *   palette by controlling its `open`.
 *
 * ## Avoid
 *
 * - Opening a palette from elsewhere too: its shortcut already reaches it
 *   from anywhere.
 *
 * ## Accessibility
 *
 * - A button named "Search" that announces its shortcut. Its shortcut shows
 *   beside its name, and in the page's list of shortcuts.
 * - Ctrl K on a Mac, a shortcut something else on the page has already
 *   claimed, and one pressed while a dialog is open are left alone.
 * - In the shell's rail, its icon alone, with its name and shortcut in a
 *   tooltip.
 */
export function CommandPaletteTrigger({ onOpen }: CommandPaletteTriggerProps) {
  const mac = useApple();
  const rail = use(InRail);
  const styles = sidebarButton({ rail });
  useShortcut(keys, onOpen, { label: "Search" });
  return (
    <Tooltip label="Search" shortcut={keys} side="inline-end" disabled={!rail}>
      <button
        type="button"
        className={styles.row}
        aria-keyshortcuts={ariaKeyShortcuts(keys, mac)}
        onClick={onOpen}
      >
        <span className={styles.icon}>
          <Icon icon={SearchIcon} />
        </span>
        <span className={styles.label}>Search</span>
        <span className={styles.shortcut}>
          <Shortcut keys={keys} decorative />
        </span>
      </button>
    </Tooltip>
  );
}
