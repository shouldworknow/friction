import { ArrowUpRight } from "lucide-react";
import { type MouseEvent, type ReactNode, createContext, use } from "react";

import { textLink } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

const styles = textLink();

/**
 * Moves to a page of the application without reloading, given its path from
 * the site's root, with any search and hash, such as "/findings/2?run=3". It
 * returns false to leave a link to the browser instead, such as one to a file
 * the router doesn't serve.
 */
export type Navigate = (path: string) => boolean | undefined;

// The application's router, if it has one.
const Router = createContext<Navigate | null>(null);

export interface LinkProviderProps {
  /**
   * Follows a link with the application's router. Keep it the same function
   * from one render to the next, since every link re-renders when it changes.
   * Once the new page shows, focus its heading, such as a `PageHeader`'s.
   */
  navigate: Navigate;
  children: ReactNode;
}

/**
 * Hands links within the application to its router, so following one doesn't
 * reload the page. Every link in the design system goes through it; wrap the
 * application in it once.
 */
export function LinkProvider({ navigate, children }: LinkProviderProps) {
  return <Router value={navigate}>{children}</Router>;
}

/**
 * Whether a click follows a link where it is, rather than asking for it
 * elsewhere, such as in a new tab or window.
 */
export const plainClick = (event: MouseEvent): boolean =>
  event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

// Where a link leads within the application, or null when it leaves it or
// moves within the page, which the browser handles itself.
function pathWithin(link: HTMLAnchorElement): string | null {
  const url = new URL(link.href);
  if (url.origin !== location.origin) return null;
  const samePage = url.pathname === location.pathname && url.search === location.search;
  if (link.getAttribute("href")?.startsWith("#") || (samePage && url.hash !== "")) return null;
  return url.pathname + url.search + url.hash;
}

/**
 * Follows a link within the application with its router, when it has one.
 * Give its result to a link's `onClick`.
 */
export function useFollow(): (event: MouseEvent<HTMLAnchorElement>) => void {
  const navigate = use(Router);
  return (event) => {
    // The browser follows the rest itself.
    if (navigate === null || event.defaultPrevented || !plainClick(event)) return;
    const path = pathWithin(event.currentTarget);
    if (path !== null && navigate(path) !== false) event.preventDefault();
  };
}

export interface LinkProps {
  /** Where it leads, such as "/findings" or a documentation page. */
  href: string;
  children: ReactNode;
  /**
   * Leads outside Friction, such as to documentation. It opens in a new tab,
   * and says so with an arrow and to assistive technologies.
   */
  external?: boolean;
}

/**
 * Leads to another page from within text, such as a finding mentioned in a
 * sentence.
 *
 * ## When to use
 *
 * - A page of the application, given its path, such as "/findings/2". Wrap
 *   the application in a `LinkProvider` once, so its router follows the link
 *   without reloading the page.
 * - **External** for a page outside Friction, such as documentation. It opens
 *   in a new tab and shows an arrow that stays on the line with its last word.
 *
 * Opening a link in a new tab, moving within the page and leaving Friction
 * are left to the browser, as is every link without a router.
 *
 * ## Avoid
 *
 * - Taking an action, such as starting an investigation: use a `Button`.
 * - Leading somewhere from outside text: use the component that holds the
 *   link, such as `Navigation`, `Breadcrumbs`, a `Table.RowHeader` with an
 *   `href` or a `Menu.LinkItem`. They go through the router too.
 *
 * ## Accessibility
 *
 * - A native link, which Enter follows.
 * - An external link tells assistive technologies it opens in a new tab.
 */
export function Link({ href, children, external = false }: LinkProps) {
  const follow = useFollow();
  if (!external) {
    return (
      <a href={href} onClick={follow}>
        {children}
      </a>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
      <span className={styles.external}>
        {/* Joins the arrow to the last word, so it doesn't wrap onto a line alone. */}
        {"\u2060"}
        <Icon icon={ArrowUpRight} size={12} />
      </span>
      <span className={styles.hidden}> (opens in a new tab)</span>
    </a>
  );
}
