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
