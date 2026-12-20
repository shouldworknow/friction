import type { ReactNode } from "react";

import { navigation } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";
import { type Concept, conceptIcons } from "../icon/concepts.ts";

const styles = navigation();

export interface NavigationRootProps {
  /** Names the navigation among others on the page, such as "Investigation". */
  "aria-label": string;
  children: ReactNode;
}

export interface NavigationListProps {
  children: ReactNode;
}

export interface NavigationItemProps {
  href: string;
  /** The concept the view shows, which gives it its icon. Nested items go without. */
  concept?: Concept;
  /** How many things the view holds, such as Findings. */
  count?: number;
  /** Whether the link leads to the page a person is on. */
  current?: boolean;
  /** What the view holds, shown beneath it while it's open, as a `Navigation.List`. */
  sublist?: ReactNode;
  children: ReactNode;
}

function Root({ children, ...props }: NavigationRootProps) {
  return (
    <nav {...props} className={styles.root}>
      {children}
    </nav>
  );
}

function List({ children }: NavigationListProps) {
  return <ul className={styles.list}>{children}</ul>;
}

function Item({ href, concept, count, current, sublist, children }: NavigationItemProps) {
  return (
    <li className={styles.item}>
      <a href={href} aria-current={current ? "page" : undefined} className={styles.link}>
        {concept && <Icon icon={conceptIcons[concept]} />}
        <span className={styles.label}>{children}</span>
        {count !== undefined && <span className={styles.count}>{count}</span>}
      </a>
      {sublist && <div className={styles.sublist}>{sublist}</div>}
    </li>
  );
}

/**
 * Links to the views of a place, such as an Investigation, in a sidebar. An
 * open view can show what it holds beneath it, such as its most pressing
 * Findings.
 */
export const Navigation = { Root, List, Item };
