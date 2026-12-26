import type { ReactNode } from "react";

import { standalone } from "../../../styled-system/recipes";

const styles = standalone();

export interface StandalonePageProps {
  /** The page, starting with its `Heading`, at level 1. */
  children: ReactNode;
}

/**
 * A page outside the shell, where there's no workspace to show, such as one
 * that creates the first: one narrow column in the middle.
 *
 * ## When to use
 *
 * - A single task that comes before the workspace, such as creating one. Start
 *   with a `Heading` at level 1 that names the page, since no header does.
 * - An address that leads nowhere, or a page that failed to open, where the
 *   workspace isn't known. Offer a way back.
 *
 * ## Avoid
 *
 * - Any page of a workspace, even an empty one: use the `Shell`, so a person
 *   can go elsewhere.
 * - A task within a page: use a `Dialog`.
 *
 * ## Accessibility
 *
 * - Its column is the main content's landmark.
 * - Taller than the window, such as at high zoom, it scrolls from its top.
 * - It provides no `Announcer`, `ToastProvider` or `ShortcutProvider`, as the
 *   `Shell` does. Add one where the page needs it.
 */
export function StandalonePage({ children }: StandalonePageProps) {
  return (
    <div className={styles.root}>
      <main className={styles.column}>{children}</main>
    </div>
  );
}
