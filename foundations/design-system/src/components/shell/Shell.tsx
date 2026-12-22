import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Menu, X } from "lucide-react";
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  use,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { dialog, shell } from "../../../styled-system/recipes";
import { Announcer } from "../announcer/Announcer.tsx";
import { Button } from "../button/Button.tsx";
import { plainClick } from "../link/Link.tsx";
import { ShortcutProvider } from "../shortcut/ShortcutProvider.tsx";
import { ToastProvider } from "../toast/Toast.tsx";
import { TooltipGroup } from "../tooltip/Tooltip.tsx";
import { InDrawer, Search, Sidebar, Workspace } from "./Sidebar.tsx";

const styles = shell();
const { backdrop } = dialog();

export interface ShellRootProps {
  /** The sidebar's content: a `Shell.Sidebar`. */
  sidebar: ReactNode;
  /** A `Shell.Header`, then `Shell.Content`. */
  children: ReactNode;
  /** Whether single-key shortcuts work, such as ?, as a person last chose. See `ShortcutProvider`. */
  characterKeys?: boolean;
  /** Keeps a person's choice of single-key shortcuts, such as in their settings. */
  onCharacterKeysChange?: (on: boolean) => void;
}

export interface ShellHeaderProps {
  /** Where the page sits, such as `Breadcrumbs`. */
  children: ReactNode;
  /** The page's actions, at the end of the header. */
  actions?: ReactNode;
}

export interface ShellContentProps {
  /** A `Shell.Main`, then an optional `Shell.Pane`. */
  children: ReactNode;
}

export interface ShellMainProps {
  children: ReactNode;
}

export interface ShellPaneProps {
  /** Names the pane, such as "Evidence". */
  "aria-label": string;
  children: ReactNode;
}

// Where the skip link leads.
const MainId = createContext("");

// Opens the drawer from the header. The drawer's dialog sits beside the page
// rather than around it, so dialogs within the page aren't nested in it, which
// would hide their backdrops.
const DrawerHandle = createContext(BaseDialog.createHandle());

// A click that follows a link in this page, rather than opening a new tab.
const followsLink = (event: MouseEvent) =>
  plainClick(event) && event.target instanceof Element && event.target.closest("a") !== null;

/** Closes the drawer once the sidebar fits beside the content again. */
function useCloseWhenSidebarFits(
  sidebar: HTMLElement | null,
  open: boolean,
  setOpen: (open: boolean) => void,
) {
  useEffect(() => {
    if (!open || sidebar === null) return undefined;
    const observer = new ResizeObserver(() => {
      if (getComputedStyle(sidebar).display !== "none") setOpen(false);
    });
    observer.observe(sidebar.parentElement ?? sidebar);
    return () => observer.disconnect();
  }, [sidebar, open, setOpen]);
}

interface DrawerProps {
  handle: BaseDialog.Handle<unknown>;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** The sidebar, again. */
  children: ReactNode;
}

/** The sidebar in a dialog from the window's edge, for where it doesn't fit beside the content. */
function Drawer({ handle, open, setOpen, children }: DrawerProps) {
  const followed = useRef(false);
  // What to do once the drawer has closed, such as open search.
  const afterClosing = useRef<(() => void) | null>(null);
  const closeThen = (then: () => void) => {
    afterClosing.current = then;
    setOpen(false);
  };
  const closed = (opened: boolean) => {
    const then = afterClosing.current;
    afterClosing.current = null;
    if (!opened) then?.();
  };
  const closeOnLink = (event: MouseEvent) => {
    if (!followsLink(event)) return;
    followed.current = true;
    setOpen(false);
  };
  // Following a link changes the page, which focuses its heading, so focus
  // isn't returned to the menu button. See LinkProvider.
  const finalFocus = () => {
    const returnFocus = !followed.current;
    followed.current = false;
    return returnFocus;
  };
  // Focus starts where a person is, rather than on the close button, whose
  // tooltip would take the first Escape.
  const popup = useRef<HTMLDivElement>(null);
  const initialFocus = () =>
    popup.current?.querySelector<HTMLElement>("a[aria-current=page]") ?? popup.current;
  return (
    <BaseDialog.Root
      handle={handle}
      open={open}
      onOpenChange={setOpen}
      onOpenChangeComplete={closed}
    >
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={backdrop} />
        <BaseDialog.Popup
          ref={popup}
          aria-label="Navigation"
          className={styles.drawer}
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          onClick={closeOnLink}
        >
          <div className={styles.drawerHeader}>
            <BaseDialog.Close render={<Button size="small" icon={X} label="Close navigation" />} />
          </div>
          <InDrawer value={closeThen}>{children}</InDrawer>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

/**
 * The frame of a screen: a sidebar, a header and the content beneath it, with
 * an optional pane beside the main content. It adapts to the space it has:
 * the pane moves beneath the main content, then the sidebar into a drawer.
 * Within it, `useAnnounce`, `useToast` and `useShortcut` work.
 *
 * ## When to use
 *
 * - Once, around each screen of the application.
 * - `Shell.Sidebar` for the workspace's views, as a `Navigation`, beneath a
 *   `Shell.Workspace` and a `Shell.Search`, with links such as help in its
 *   footer.
 * - `Shell.Header` for where the page sits, such as `Breadcrumbs`, and the
 *   page's actions. Where space runs out, where the page sits shortens, and
 *   in a narrow window the actions move beneath it.
 * - `Shell.Content` for a `Shell.Main`, then a `Shell.Pane` where something
 *   supports the main content, such as a Finding's Evidence.
 *
 * ## Avoid
 *
 * - Adding a `ToastProvider`, an `Announcer` or a `ShortcutProvider` within
 *   it: it provides each, and a second `ToastProvider` would show its toasts
 *   in the same corner.
 * - The page's name and description in its header: use a `PageHeader` in
 *   `Shell.Main`.
 *
 * ## Accessibility
 *
 * - A skip link, the first stop for the keyboard, passes the sidebar and
 *   focuses the main content.
 * - The header, the main content and the pane are landmarks. Name the pane
 *   with `aria-label`, such as "Evidence". It can be focused, so a keyboard
 *   can scroll it.
 * - Where the sidebar doesn't fit, a button named "Open navigation" opens it
 *   in a dialog named "Navigation". Focus starts on the link to the current
 *   page, and Escape closes it, returning focus to that button, as its close
 *   button does. Following one of its links closes it and leaves focus to the
 *   new page.
 * - `Shell.Search` opens with ⌘K on Apple's platforms, or Ctrl K elsewhere,
 *   from anywhere on the page, and announces its shortcut. Ctrl K on a Mac,
 *   a shortcut something else on the page has already claimed, and one
 *   pressed while a dialog is open are left alone. The drawer, which holds
 *   search, isn't such a dialog.
 * - ? or ⌘/ lists the page's shortcuts. Offer the list from the workspace
 *   menu too, beside the person's own preferences: an item that calls
 *   `useShortcuts().showAll`, showing ⌘/. See `ShortcutProvider`.
 */
function Root({ sidebar, children, characterKeys, onCharacterKeysChange }: ShellRootProps) {
  const mainId = useId();
  const [drawer] = useState(() => BaseDialog.createHandle());
  const [open, setOpen] = useState(false);
  const [sidebarElement, setSidebarElement] = useState<HTMLElement | null>(null);
  useCloseWhenSidebarFits(sidebarElement, open, setOpen);
  return (
    <MainId value={mainId}>
      <DrawerHandle value={drawer}>
        <Announcer>
          <TooltipGroup>
            <ShortcutProvider
              characterKeys={characterKeys}
              onCharacterKeysChange={onCharacterKeysChange}
            >
              <ToastProvider>
                <div className={styles.root}>
                  <a href={`#${mainId}`} className={styles.skip}>
                    Skip to content
                  </a>
                  {/* The sidebar renders here and, when it doesn't fit, in the drawer. */}
                  <div ref={setSidebarElement} className={styles.sidebar}>
                    {sidebar}
                  </div>
                  <div className={styles.column}>{children}</div>
                </div>
                <Drawer handle={drawer} open={open} setOpen={setOpen}>
                  {sidebar}
                </Drawer>
              </ToastProvider>
            </ShortcutProvider>
          </TooltipGroup>
        </Announcer>
      </DrawerHandle>
    </MainId>
  );
}

/**
 * The bar above the content: where the page sits, and its actions. Where the
 * sidebar doesn't fit, it starts with a button that opens it in a drawer.
 */
function Header({ children, actions }: ShellHeaderProps) {
  return (
    <header className={styles.header}>
      <span className={styles.menu}>
        <BaseDialog.Trigger
          handle={use(DrawerHandle)}
          render={<Button size="small" icon={Menu} label="Open navigation" />}
        />
      </span>
      <div className={styles.start}>{children}</div>
      {actions && <div className={styles.end}>{actions}</div>}
    </header>
  );
}

function Content({ children }: ShellContentProps) {
  return <div className={styles.content}>{children}</div>;
}

function Main({ children }: ShellMainProps) {
  return (
    // Focusable by the skip link, not by tabbing.
    <main id={use(MainId)} tabIndex={-1} className={styles.main}>
      {children}
    </main>
  );
}

/** Supports the main content, such as a Finding's Evidence. */
function Pane({ children, ...props }: ShellPaneProps) {
  return (
    <>
      <div className={styles.paneLine} />
      {/* Focusable, so a keyboard can scroll it even when it holds only text. */}
      <aside {...props} tabIndex={0} className={styles.pane}>
        {children}
      </aside>
    </>
  );
}

/** The frame of a screen. `Root` says how to use it. */
export const Shell = { Root, Sidebar, Workspace, Search, Header, Content, Main, Pane };
