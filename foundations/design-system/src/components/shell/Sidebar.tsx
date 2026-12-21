import { Menu as BaseMenu } from "@base-ui/react/menu";
import { ChevronsUpDown, Search as SearchIcon } from "lucide-react";
import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useEffectEvent,
  useSyncExternalStore,
} from "react";

import { cx } from "../../../styled-system/css";
import { sidebar } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";
import { Menu } from "../menu/Menu.tsx";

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

const apple = () => /Mac|iPhone|iPad/.test(navigator.userAgent);
const unchanging = () => () => undefined;

/**
 * Whether a person is on one of Apple's platforms. A server can't tell, so
 * the page renders as elsewhere at first, then as in the browser.
 */
const useApple = () => useSyncExternalStore(unchanging, apple, () => false);

/** Whether a key is K, by its letter, or by its place where the layout has no Latin letters. */
const isK = (event: KeyboardEvent) =>
  /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() === "k" : event.code === "KeyK";

/**
 * Calls `onShortcut` when a person presses ⌘K on Apple's platforms, or Ctrl K
 * elsewhere. Only the platform's own modifier: on a Mac, Ctrl K in a text
 * field deletes to the end of the line.
 */
function useSearchShortcut(onShortcut: () => void, mac: boolean, enabled: boolean) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const [modifier, other] = mac ? [event.metaKey, event.ctrlKey] : [event.ctrlKey, event.metaKey];
    const only = modifier && !other && !event.altKey && !event.shiftKey;
    // A shortcut something else on the page has already claimed, such as an editor's, is left to it.
    if (!only || !isK(event) || event.defaultPrevented) return;
    // Browsers use the shortcut for their own search.
    event.preventDefault();
    if (!event.repeat) onShortcut();
  });
  useEffect(() => {
    if (!enabled) return undefined;
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}

/** Opens search, such as a command palette, also with ⌘K, or Ctrl K beyond Apple's platforms. */
function Search({ onSearch }: ShellSearchProps) {
  const mac = useApple();
  const closeDrawer = use(InDrawer);
  useSearchShortcut(onSearch, mac, closeDrawer === null);
  return (
    <button
      type="button"
      className={styles.row}
      aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}
      // From the drawer, search opens over the page, not over the drawer.
      onClick={() => (closeDrawer ? closeDrawer(onSearch) : onSearch())}
    >
      <span className={styles.icon}>
        <Icon icon={SearchIcon} />
      </span>
      <span className={styles.label}>Search</span>
      <kbd aria-hidden className={styles.shortcut}>
        {mac ? "⌘K" : "Ctrl K"}
      </kbd>
    </button>
  );
}

export { Search, Sidebar, Workspace };
