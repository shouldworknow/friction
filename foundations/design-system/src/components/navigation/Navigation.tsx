import { Menu as BaseMenu } from "@base-ui/react/menu";
import { ChevronsUpDown, CircleHelp, Keyboard } from "lucide-react";
import { Children, createContext, type ReactNode, use } from "react";

import { cx } from "../../../styled-system/css";
import { navigation, sidebarButton } from "../../../styled-system/recipes";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";
import { type Concept, conceptIcons } from "../icon/concepts.ts";
import { useFollow } from "../link/Link.tsx";
import { Menu } from "../menu/Menu.tsx";
import { InRail } from "../shell/rail.ts";
import { useShortcuts } from "../shortcut/ShortcutProvider.tsx";
import { Tooltip } from "../tooltip/Tooltip.tsx";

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
  /** How many things the view holds, such as findings. */
  count?: number;
  /** Whether the link leads to the page a person is on. */
  current?: boolean;
  /** What the view holds, shown beneath it while it's open, as a `Navigation.List`. */
  sublist?: ReactNode;
  /** The view's name, such as "Findings". */
  children: string;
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

export interface NavigationHelpProps {
  /** Ways to get help, such as `Menu.LinkItem`s to documentation, before the list of shortcuts. */
  children?: ReactNode;
}

export interface NavigationWorkspaceProps {
  /** The workspace's name, which its initial stands beside. */
  name: string;
  /**
   * What the menu holds, set apart by separators: such as the workspace's
   * settings and members, other workspaces to switch to, in a group named
   * "Switch workspace", and the person's own account.
   */
  children: ReactNode;
}

// Whether items sit in an open view's sublist, where they go without icons.
const Nested = createContext(false);

/**
 * Links to the views of a place, such as a workspace, in a sidebar. Build it
 * from a `List` of `Item`s, each leading to a view. An open view can show
 * what it holds beneath it, as its `sublist`, such as its most pressing
 * findings.
 *
 * ## When to use
 *
 * - The views of a workspace, in `Shell.Sidebar`, beneath the
 *   `Navigation.Workspace` a person is in, in the sidebar's `header`, whose
 *   menu leads to its settings, other workspaces and their own account, and
 *   above `Navigation.Help`, in its `footer`, which leads to documentation
 *   and the list of keyboard shortcuts.
 *
 * Give a view that shows one of Friction's concepts its `concept`, which
 * gives it the concept's icon, or an `icon` otherwise. Names line up whether
 * or not a view has an icon, and items in a sublist go without. A `count`
 * says how many things the view holds, such as findings. Where the sidebar
 * shows as a rail, views show their icons alone, so give each top-level view
 * one; one without shows its initial.
 *
 * ## Avoid
 *
 * - Moving between views of one thing, such as a finding's summary and
 *   evidence: use `Tabs`.
 * - Showing where a page sits: use `Breadcrumbs`.
 * - Leading somewhere from within text: use a `Link`.
 *
 * ## Accessibility
 *
 * - A navigation landmark, named by its label among the others on the page,
 *   such as with the workspace's name.
 * - Its views are a list of links, and a sublist is a list nested in its
 *   view's item.
 * - The link to the page a person is on is marked as the current page. It's
 *   filled, and outlined in forced colors.
 * - A count is heard with a unit, such as "Findings (8 items)", rather than
 *   as a bare number.
 * - Focus tints and underlines a link.
 * - In a rail, a view's name shows in a tooltip beside it, while the link
 *   still carries it.
 */
function Root({ children, ...props }: NavigationRootProps) {
  const styles = navigation();
  return (
    <nav {...props} className={styles.root}>
      {children}
    </nav>
  );
}

function List({ children }: NavigationListProps) {
  const styles = navigation();
  return <ul className={styles.list}>{children}</ul>;
}

function Item({ href, concept, icon, count, current, sublist, children }: NavigationItemProps) {
  const nested = use(Nested);
  const rail = use(InRail);
  const styles = navigation({ rail });
  const follow = useFollow();
  const glyph = concept ? conceptIcons[concept] : icon;
  return (
    <li className={styles.item}>
      <Tooltip label={children} side="inline-end" disabled={!rail}>
        <a
          href={href}
          onClick={follow}
          aria-current={current ? "page" : undefined}
          className={styles.link}
        >
          {/* Top-level labels line up whether or not their view has an icon. */}
          {!nested && (
            <span className={styles.glyph}>
              {glyph ? <Icon icon={glyph} /> : rail && <span aria-hidden>{initial(children)}</span>}
            </span>
          )}
          <span className={styles.label}>{children}</span>
          {count !== undefined && (
            <>
              <span aria-hidden className={styles.count}>
                {count}
              </span>
              {/* Heard with a unit, rather than as a bare number. */}
              <span
                className={styles.spoken}
              >{`(${count} ${count === 1 ? "item" : "items"})`}</span>
            </>
          )}
        </a>
      </Tooltip>
      {sublist && (
        <div className={styles.sublist}>
          <Nested value={true}>{sublist}</Nested>
        </div>
      )}
    </li>
  );
}

// The first character as a person sees it, even one made of several code points, such as an emoji.
const initial = (name: string) =>
  new Intl.Segmenter().segment(name.trim())[Symbol.iterator]().next().value?.segment.toUpperCase();

/**
 * The workspace a person is in, at the top of the sidebar, opening a menu of
 * its settings, other workspaces and their own account. In a rail, its
 * initial alone, with its name in a tooltip.
 */
function Workspace({ name, children }: NavigationWorkspaceProps) {
  const rail = use(InRail);
  const row = sidebarButton({ rail });
  return (
    <Menu.Root>
      <Tooltip label={name} side="inline-end" disabled={!rail}>
        <BaseMenu.Trigger className={row.row}>
          <span aria-hidden className={row.icon}>
            <span className={row.mark}>{initial(name)}</span>
          </span>
          <span className={cx(row.label, row.name)}>{name}</span>
          {!rail && (
            <span className={row.icon}>
              <Icon icon={ChevronsUpDown} />
            </span>
          )}
        </BaseMenu.Trigger>
      </Tooltip>
      <Menu.Popup>{children}</Menu.Popup>
    </Menu.Root>
  );
}

/**
 * Help, at the foot of the sidebar, opening a menu of ways to get it, such as
 * documentation, and the list of keyboard shortcuts, which it adds last. In
 * a rail, its icon alone, with its name in a tooltip. Needs a
 * `ShortcutProvider`, such as the Shell's.
 */
function Help({ children }: NavigationHelpProps) {
  const rail = use(InRail);
  const row = sidebarButton({ rail });
  const { showAll } = useShortcuts();
  return (
    <Menu.Root>
      <Tooltip label="Help" side="inline-end" disabled={!rail}>
        <BaseMenu.Trigger className={row.row}>
          <span className={row.icon}>
            <Icon icon={CircleHelp} />
          </span>
          <span className={row.label}>Help</span>
        </BaseMenu.Trigger>
      </Tooltip>
      <Menu.Popup>
        {children}
        {Children.toArray(children).length > 0 && <Menu.Separator />}
        <Menu.Item icon={Keyboard} shortcut="Mod+/" onClick={showAll}>
          Keyboard shortcuts
        </Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  );
}

/** Links to the views of a place, such as a workspace, in a sidebar. `Root` says how to use it. */
export const Navigation = { Root, Workspace, List, Item, Help };
