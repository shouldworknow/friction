import type { ReactNode } from "react";

import { empty } from "../../../styled-system/recipes";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";

const styles = empty();

export interface EmptyProps {
  /** What isn't there yet, such as "No Findings yet". */
  title: string;
  /** Why, or what will fill it, in a sentence. */
  description?: string;
  /** What the view would show, such as a Finding's icon. */
  icon?: LucideIcon;
  /** The one action that fills it, if a person can take one, such as a Button. */
  action?: ReactNode;
}

/**
 * Stands in for a view with nothing to show yet, such as Findings before any
 * Run has finished. It says so quietly, why, and what fills it.
 *
 * ## When to use
 *
 * - A view, or a `Table.Message` in a table, before there's anything in it.
 * - With an action, where a person can fill it, such as starting an
 *   Investigation. Offer the one action that does.
 * - With an icon for what the view would show, such as a Finding's.
 *
 * Say what isn't there yet in its title, such as "No Findings yet", and why,
 * or what will fill it, in its description.
 *
 * ## Avoid
 *
 * - Content that failed to load, or a page that doesn't exist: use
 *   `ErrorState`.
 * - Content that is still loading: use `Loading`.
 * - Telling a person something about a view that has content: use a
 *   `Notice`.
 *
 * ## Accessibility
 *
 * - Its icon is decorative, so assistive technologies skip it.
 * - Its title is text, not a heading, so the page's outline stays the same.
 * - It isn't announced when it appears: announcing it is up to the page,
 *   with `useAnnounce`.
 */
export function Empty({ title, description, icon, action }: EmptyProps) {
  return (
    <div className={styles.root}>
      {icon && (
        <span className={styles.icon}>
          <Icon icon={icon} />
        </span>
      )}
      <p className={styles.title}>{title}</p>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
