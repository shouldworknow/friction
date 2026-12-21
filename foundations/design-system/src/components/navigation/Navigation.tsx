import { createContext, type ReactNode, use } from "react";

import { navigation } from "../../../styled-system/recipes";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";
import { type Concept, conceptIcons } from "../icon/concepts.ts";
import { useFollow } from "../link/Link.tsx";

const styles = navigation();

export interface NavigationRootProps {
  /** Names the navigation among others on the page, such as a workspace’s name. */
  "aria-label": string;
  children: ReactNode;
}

export interface NavigationListProps {
  children: ReactNode;
}

interface ItemShared {
  href: string;
  /** How many things the view holds, such as Findings. */
  count?: number;
  /** Whether the link leads to the page a person is on. */
  current?: boolean;
  /** What the view holds, shown beneath it while it's open, as a `Navigation.List`. */
  sublist?: ReactNode;
  children: ReactNode;
}

interface ConceptItem extends ItemShared {
  /** The concept the view shows, which gives it its icon. Nested items go without. */
  concept?: Concept;
  icon?: never;
}

interface IconItem extends ItemShared {
  concept?: never;
  /** An icon for a view that isn't one of Friction's concepts. */
  icon: LucideIcon;
}

export type NavigationItemProps = ConceptItem | IconItem;

// Whether items sit in an open view's sublist, where they go without icons.
const Nested = createContext(false);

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

function Item({ href, concept, icon, count, current, sublist, children }: NavigationItemProps) {
  const nested = use(Nested);
  const follow = useFollow();
  const glyph = concept ? conceptIcons[concept] : icon;
  return (
    <li className={styles.item}>
      <a
        href={href}
        onClick={follow}
        aria-current={current ? "page" : undefined}
        className={styles.link}
      >
        {/* Top-level labels line up whether or not their view has an icon. */}
        {!nested && <span className={styles.glyph}>{glyph && <Icon icon={glyph} />}</span>}
        <span className={styles.label}>{children}</span>
        {count !== undefined && <span className={styles.count}>{count}</span>}
      </a>
      {sublist && (
        <div className={styles.sublist}>
          <Nested value={true}>{sublist}</Nested>
        </div>
      )}
    </li>
  );
}

/**
 * Links to the views of a place, such as a workspace, in a sidebar. An
 * open view can show what it holds beneath it, such as its most pressing
 * Findings.
 */
export const Navigation = { Root, List, Item };
