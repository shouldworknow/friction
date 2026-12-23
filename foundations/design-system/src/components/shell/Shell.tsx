import { createContext, type ReactNode, use, useId, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";

import { shell } from "../../../styled-system/recipes";
import { Announcer } from "../announcer/Announcer.tsx";
import { LandmarkScrollArea } from "../scroll/ScrollArea.tsx";
import { ShortcutProvider, ShortcutsEverywhere } from "../shortcut/ShortcutProvider.tsx";
import { ToastProvider } from "../toast/Toast.tsx";
import { TooltipGroup } from "../tooltip/Tooltip.tsx";
import { InRail } from "./rail.ts";
import { Sidebar } from "./Sidebar.tsx";

const styles = shell();

export interface ShellRootProps {
  /** The sidebar's content: a `Shell.Sidebar`. */
  sidebar: ReactNode;
  /** The bar above the content: a `Shell.Header`. */
  header: ReactNode;
  /** A `Shell.Main`, then an optional `Shell.Pane`. */
  children: ReactNode;
  /** Whether single-key shortcuts work, such as ?, as a person last chose. See `ShortcutProvider`. */
  characterKeys?: boolean;
  /** Keeps a person's choice of single-key shortcuts, such as in their settings. */
  onCharacterKeysChange?: (on: boolean) => void;
  /** Where a person turns single-key shortcuts on or off, such as their settings, which the list links to. */
  characterKeysSetting?: string;
}

export interface ShellHeaderProps {
  /** Where the page sits, such as `Breadcrumbs`. */
  children: ReactNode;
  /** The page's actions, at the end of the header. */
  actions?: ReactNode;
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

/**
 * Whether the sidebar shows as a rail, which its style decides by the room
 * the shell has. Its width changes just when that does, so it's watched for
 * that, and the change shows in the same frame as the new width.
 */
function useRail(sidebar: HTMLElement | null) {
  const [rail, setRail] = useState(false);
  useLayoutEffect(() => {
    if (sidebar === null) return undefined;
    const isRail = () => getComputedStyle(sidebar).getPropertyValue("--shell-rail").trim() === "1";
    setRail(isRail());
    const observer = new ResizeObserver(() => flushSync(() => setRail(isRail())));
    observer.observe(sidebar);
    return () => observer.disconnect();
  }, [sidebar]);
  return rail;
}

/**
 * The frame of a screen: a sidebar, a header and the main content beneath
 * it, with an optional pane beside it. It adapts to the space it has: the
 * pane moves beneath the main content, then the sidebar narrows to a rail of
 * its icons. Within it, `useAnnounce`, `useToast` and `useShortcut` work.
 *
 * ## When to use
 *
 * - Once, around each screen of the application.
 * - `Shell.Sidebar` for the workspace's views, as a `Navigation`, beneath a
 *   `Navigation.Workspace` and a `CommandPaletteTrigger`, with a
 *   `Navigation.Help` in its footer. Their shortcuts, such as search's, are
 *   listed as working everywhere.
 * - `Shell.Header` for where the page sits, such as `Breadcrumbs`, and the
 *   page's actions. Where space runs out, where the page sits shortens, and
 *   in a narrow window the actions move beneath it.
 * - `Shell.Main` for the page, then a `Shell.Pane` where something supports
 *   it, such as a finding's evidence.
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
 *   with `aria-label`, such as "Evidence". When it scrolls on its own, a
 *   keyboard reaches it to scroll it.
 * - Where the sidebar doesn't fit beside the content, it shows as a rail:
 *   each of its rows shows its icon alone and keeps its name, which a
 *   tooltip shows beside it.
 * - ? or ⌘/ lists the page's shortcuts, as `Navigation.Help` does. Put a
 *   `CharacterKeysSwitch` in the person's settings, and link the list to it
 *   with `characterKeysSetting`. See `ShortcutProvider`.
 */
function Root({
  sidebar,
  header,
  children,
  characterKeys,
  onCharacterKeysChange,
  characterKeysSetting,
}: ShellRootProps) {
  const mainId = useId();
  const [sidebarElement, setSidebarElement] = useState<HTMLElement | null>(null);
  const rail = useRail(sidebarElement);
  return (
    <MainId value={mainId}>
      <Announcer>
        <TooltipGroup>
          <ShortcutProvider
            characterKeys={characterKeys}
            onCharacterKeysChange={onCharacterKeysChange}
            characterKeysSetting={characterKeysSetting}
          >
            <ToastProvider>
              <div className={styles.root}>
                <a href={`#${mainId}`} className={styles.skip}>
                  Skip to content
                </a>
                <div ref={setSidebarElement} className={styles.sidebar}>
                  {/* Its shortcuts, such as search's, work on every page. */}
                  <ShortcutsEverywhere>
                    <InRail value={rail}>{sidebar}</InRail>
                  </ShortcutsEverywhere>
                </div>
                <div className={styles.column}>
                  {header}
                  {/* One scrolling column until the pane fits beside the main content. */}
                  <div className={styles.content}>{children}</div>
                </div>
              </div>
            </ToastProvider>
          </ShortcutProvider>
        </TooltipGroup>
      </Announcer>
    </MainId>
  );
}

/** The bar above the content: where the page sits, and its actions. */
function Header({ children, actions }: ShellHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.start}>{children}</div>
      {actions && <div className={styles.end}>{actions}</div>}
    </header>
  );
}

function Main({ children }: ShellMainProps) {
  return (
    // Focusable by the skip link, not by tabbing.
    <main id={use(MainId)} tabIndex={-1} className={styles.main}>
      {children}
    </main>
  );
}

/** Supports the main content, such as a finding's evidence. */
function Pane({ "aria-label": label, children }: ShellPaneProps) {
  return (
    <>
      <div className={styles.paneLine} />
      <div className={styles.pane}>
        {/* Beside the main content, it scrolls on its own, as a landmark a keyboard reaches. */}
        <LandmarkScrollArea viewport={{ role: "complementary", label }}>
          <div className={styles.paneContent}>{children}</div>
        </LandmarkScrollArea>
      </div>
    </>
  );
}

/** The frame of a screen. `Root` says how to use it. */
export const Shell = { Root, Sidebar, Header, Main, Pane };
