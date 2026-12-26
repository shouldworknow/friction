import { createContext, type ReactNode, use, useId, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";

import { shell } from "../../../styled-system/recipes";
import { Announcer } from "../announcer/Announcer.tsx";
import { LandmarkScrollArea } from "../scroll/ScrollArea.tsx";
import { ShortcutProvider } from "../shortcut/ShortcutProvider.tsx";
import { ShortcutsEverywhere } from "../shortcut/shortcuts.tsx";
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
}

export interface ShellHeaderProps {
  /** Where the page sits, such as `Breadcrumbs`. */
  children: ReactNode;
  /** The page's actions, at the end of the header. */
  actions?: ReactNode;
}

export interface ShellMainProps {
  /**
   * Something to decide about the whole page, as a `Notice` with its actions,
   * such as whether to import a session. It stays in view as the page scrolls,
   * except in a narrow window. Keep its text to a sentence or two: the
   * keyboard scrolls content clear of about three lines.
   */
  notice?: ReactNode;
  children: ReactNode;
}

export interface ShellPaneProps {
  /** Names the pane, such as "Evidence". */
  label: string;
  children: ReactNode;
}

const SkipTargetId = createContext("");

// Flushes at once, so the rows change in the same frame as the sidebar's width.
function useRail(sidebar: HTMLElement | null) {
  const [rail, setRail] = useState(false);
  useLayoutEffect(() => {
    if (sidebar === null) return undefined;
    const isRail = () => getComputedStyle(sidebar).getPropertyValue("--shell-rail").trim() === "1";
    let current = isRail();
    setRail(current);
    const observer = new ResizeObserver(() => {
      if (isRail() === current) return;
      current = !current;
      flushSync(() => setRail(current));
    });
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
 * - `Shell.Header` for the page's name and where it sits, as `Breadcrumbs`,
 *   and the page's actions. Where space runs out, the name shortens, and in a
 *   narrow window the actions move beneath it.
 * - `Shell.Main` for the page, then a `Shell.Pane` where something supports
 *   it, such as a finding's evidence.
 * - `notice` on `Shell.Main` for something to decide about the whole page,
 *   such as whether to import the session it shows, so its actions stay in
 *   reach while a person reads.
 *
 * ## Avoid
 *
 * - A page with no workspace to show yet, such as one that creates the first:
 *   use a `StandalonePage`.
 * - Adding a `ToastProvider`, an `Announcer` or a `ShortcutProvider` within
 *   it: it provides each, and a second `ToastProvider` would show its toasts
 *   in the same corner.
 * - The page's name again at the top of `Shell.Main`, where its header names
 *   it. A page that needs more than a name uses a `PageHeader` instead.
 *
 * ## Accessibility
 *
 * - A skip link, the first stop for the keyboard, passes the sidebar and
 *   focuses the main content.
 * - The header, the main content and the pane are landmarks. Name the pane
 *   with `label`, such as "Evidence". When it scrolls on its own, a
 *   keyboard reaches it to scroll it.
 * - What the keyboard reaches in the main content scrolls clear of its notice.
 *   In a narrow window, such as at high zoom, the notice scrolls with the
 *   page, to leave room to read.
 * - Where the sidebar doesn't fit beside the content, it shows as a rail:
 *   each of its rows shows its icon alone and keeps its name, which a
 *   tooltip shows beside it.
 * - ⌘/ lists the page's shortcuts, as `Navigation.Help` does.
 */
function Root({ sidebar, header, children }: ShellRootProps) {
  const skipTargetId = useId();
  const [sidebarElement, setSidebarElement] = useState<HTMLElement | null>(null);
  const rail = useRail(sidebarElement);
  return (
    <SkipTargetId value={skipTargetId}>
      <Announcer>
        <TooltipGroup>
          <ShortcutProvider>
            <ToastProvider>
              <div className={styles.root}>
                <a href={`#${skipTargetId}`} className={styles.skip}>
                  Skip to content
                </a>
                <div ref={setSidebarElement} className={styles.sidebar}>
                  <ShortcutsEverywhere>
                    <InRail value={rail}>{sidebar}</InRail>
                  </ShortcutsEverywhere>
                </div>
                <div className={styles.column}>
                  {header}
                  <div className={styles.content}>{children}</div>
                </div>
              </div>
            </ToastProvider>
          </ShortcutProvider>
        </TooltipGroup>
      </Announcer>
    </SkipTargetId>
  );
}

/** The bar above the content: the page's name, where it sits, and its actions. */
function Header({ children, actions }: ShellHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.start}>{children}</div>
      {actions && <div className={styles.end}>{actions}</div>}
    </header>
  );
}

function Main({ notice, children }: ShellMainProps) {
  return (
    <main id={use(SkipTargetId)} tabIndex={-1} className={styles.main}>
      {notice && <div className={styles.notice}>{notice}</div>}
      {children}
    </main>
  );
}

/** Supports the main content, such as a finding's evidence. */
function Pane({ label, children }: ShellPaneProps) {
  return (
    <>
      <div className={styles.paneLine} />
      <div className={styles.pane}>
        <LandmarkScrollArea viewport={{ role: "complementary", label }}>
          <div className={styles.paneContent}>{children}</div>
        </LandmarkScrollArea>
      </div>
    </>
  );
}

/** The frame of a screen. `Root` says how to use it. */
export const Shell = { Root, Sidebar, Header, Main, Pane };
