import { Menu as BaseMenu } from "@base-ui/react/menu";
import { ChevronsUpDown, Search as SearchIcon } from "lucide-react";
import { createContext, type ReactNode, use } from "react";

import { cx } from "../../../styled-system/css";
import { sidebar } from "../../../styled-system/recipes";
import { useApple } from "../client.ts";
import { Icon } from "../icon/Icon.tsx";
import { Menu } from "../menu/Menu.tsx";
import { ariaKeyShortcuts } from "../shortcut/format.ts";
import { Shortcut } from "../shortcut/Shortcut.tsx";
import { useShortcut } from "../shortcut/ShortcutProvider.tsx";

const styles = sidebar();

export interface ShellSidebarProps {
  /** Above the navigation: a `Shell.Workspace`, then a `Shell.Search`. */
  header?: ReactNode;
  /** The workspace's views, as a `Navigation`. */
  children: ReactNode;
  /** At the bottom, such as a link to help. */
  footer?: ReactNode;
}

export interface ShellWorkspaceProps {
  /** The workspace's name, which its initial stands beside. */
  name: string;
  /**
   * What the menu holds, in groups: such as the workspace's settings and
   * members, other workspaces to switch to, and the person's own account.
   */
  children: ReactNode;
}

export interface ShellSearchProps {
  /** Opens search, from the button or the keyboard shortcut. */
  onSearch: () => void;
}

/**
 * In the copy of the sidebar in the shell's drawer, closes the drawer, then
 * does something, such as opening search; elsewhere, null. The sidebar
 * beside the content stays mounted, even while hidden, so it alone listens
 * for keyboard shortcuts.
 */
export const InDrawer = createContext<((then: () => void) => void) | null>(null);

function Sidebar({ header, children, footer }: ShellSidebarProps) {
  return (
    <div className={styles.root}>
      {header && <div className={styles.header}>{header}</div>}
      {children}
      {footer && <div className={styles.footer}>{footer}</div>}
    </div>
  );
}

// The first character as a person sees it, even one made of several code points, such as an emoji.
const initial = (name: string) =>
  new Intl.Segmenter().segment(name.trim())[Symbol.iterator]().next().value?.segment.toUpperCase();

/**
 * The workspace a person is in, opening a menu of its settings, other
 * workspaces and their own account.
 */
function Workspace({ name, children }: ShellWorkspaceProps) {
  return (
    <Menu.Root>
      <BaseMenu.Trigger className={styles.row}>
        <span aria-hidden className={styles.icon}>
          <span className={styles.mark}>{initial(name)}</span>
        </span>
        <span className={cx(styles.label, styles.name)}>{name}</span>
        <span className={styles.icon}>
          <Icon icon={ChevronsUpDown} />
        </span>
      </BaseMenu.Trigger>
      <Menu.Popup>{children}</Menu.Popup>
    </Menu.Root>
  );
}

const searchKeys = "Mod+K";

/** Opens search, such as a command palette, also with ⌘K, or Ctrl K beyond Apple's platforms. */
function Search({ onSearch }: ShellSearchProps) {
  const mac = useApple();
  const closeDrawer = use(InDrawer);
  // The sidebar beside the page holds it; the one in the drawer, a copy, doesn't.
  useShortcut(searchKeys, onSearch, { label: "Search", enabled: closeDrawer === null });
  return (
    <button
      type="button"
      className={styles.row}
      aria-keyshortcuts={ariaKeyShortcuts(searchKeys, mac)}
      // From the drawer, search opens over the page, not over the drawer.
      onClick={() => (closeDrawer ? closeDrawer(onSearch) : onSearch())}
    >
      <span className={styles.icon}>
        <Icon icon={SearchIcon} />
      </span>
      <span className={styles.label}>Search</span>
      <span className={styles.shortcut}>
        <Shortcut keys={searchKeys} decorative />
      </span>
    </button>
  );
}

export { Search, Sidebar, Workspace };
