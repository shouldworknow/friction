import type { ReactNode } from "react";

import { sidebar } from "../../../styled-system/recipes";
import { ScrollArea } from "../scroll/ScrollArea.tsx";

const styles = sidebar();

export interface ShellSidebarProps {
  /** Above the navigation: a `Navigation.Workspace`, then a `CommandPaletteTrigger`. */
  header?: ReactNode;
  /** The workspace's views, as a `Navigation`, which scroll when they're many. */
  children: ReactNode;
  /** At the bottom, such as help. */
  footer?: ReactNode;
}

/** The sidebar's content: the workspace and search above its views, and help below. */
export function Sidebar({ header, children, footer }: ShellSidebarProps) {
  return (
    <div className={styles.root}>
      {header && <div className={styles.header}>{header}</div>}
      {/* Its links keep themselves in view as focus moves through them. */}
      <ScrollArea list>{children}</ScrollArea>
      {footer && <div className={styles.footer}>{footer}</div>}
    </div>
  );
}
