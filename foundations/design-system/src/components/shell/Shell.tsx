import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Menu } from "lucide-react";
import { createContext, type MouseEvent, type ReactNode, use, useId, useState } from "react";

import { dialog, shell } from "../../../styled-system/recipes";
import { Button } from "../button/Button.tsx";

const styles = shell();
const { backdrop } = dialog();

export interface ShellRootProps {
  /** The sidebar's content, such as a `Navigation`. */
  sidebar: ReactNode;
  /** A `Shell.Header`, then `Shell.Content`. */
  children: ReactNode;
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

function Root({ sidebar, children }: ShellRootProps) {
  const mainId = useId();
  const [open, setOpen] = useState(false);
  // Following a link in the drawer leaves it, as the page changes.
  const closeOnLink = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest("a")) setOpen(false);
  };
  return (
    <MainId value={mainId}>
      <BaseDialog.Root open={open} onOpenChange={setOpen}>
        <div className={styles.root}>
          <a href={`#${mainId}`} className={styles.skip}>
            Skip to content
          </a>
          <div className={styles.sidebar}>{sidebar}</div>
          <div className={styles.column}>{children}</div>
        </div>
        <BaseDialog.Portal>
          <BaseDialog.Backdrop className={backdrop} />
          <BaseDialog.Popup aria-label="Navigation" className={styles.drawer} onClick={closeOnLink}>
            {sidebar}
          </BaseDialog.Popup>
        </BaseDialog.Portal>
      </BaseDialog.Root>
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
        <BaseDialog.Trigger render={<Button icon={Menu} label="Open navigation" />} />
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
    <aside {...props} className={styles.pane}>
      {children}
    </aside>
  );
}

/**
 * The frame of a screen: a sidebar, a header and the content beneath it, with
 * an optional pane beside the main content. It adapts to the space it has: the
 * pane moves beneath the main content, then the sidebar into a drawer.
 */
export const Shell = { Root, Header, Content, Main, Pane };
