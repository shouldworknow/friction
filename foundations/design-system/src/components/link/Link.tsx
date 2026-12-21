import { ArrowUpRight } from "lucide-react";
import { type MouseEvent, type ReactNode, createContext, use } from "react";

import { textLink } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

const styles = textLink();

// The application's router, if it has one.
const Navigate = createContext<((href: string) => void) | null>(null);

export interface LinkProviderProps {
  /** Moves to a page of the application, such as with its router, without reloading. */
  navigate: (href: string) => void;
  children: ReactNode;
}

/**
 * Hands links within the application to its router, so following one doesn't
 * reload the page. Every link in the design system goes through it; wrap the
 * application in it once.
 */
export function LinkProvider({ navigate, children }: LinkProviderProps) {
  return <Navigate value={navigate}>{children}</Navigate>;
}

// Whether a click asks for the link elsewhere, such as in a new tab, or as a download.
function opensElsewhere(event: MouseEvent<HTMLAnchorElement>): boolean {
  const link = event.currentTarget;
  const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
  return (
    event.button !== 0 ||
    modified ||
    !["", "_self"].includes(link.target) ||
    link.hasAttribute("download")
  );
}

// Whether a link leaves the application, or moves within the page.
function staysOutOfRouter(link: HTMLAnchorElement): boolean {
  const url = new URL(link.href);
  const samePage = url.pathname === location.pathname && url.search === location.search;
  return url.origin !== location.origin || (samePage && url.hash !== "");
}

/**
 * Follows a link within the application with its router, when it has one.
 * Give its result to a link's `onClick`.
 */
export function useFollow(): (event: MouseEvent<HTMLAnchorElement>) => void {
  const navigate = use(Navigate);
  return (event) => {
    // The browser follows the rest itself.
    if (navigate === null || event.defaultPrevented) return;
    if (opensElsewhere(event) || staysOutOfRouter(event.currentTarget)) return;
    event.preventDefault();
    navigate(event.currentTarget.getAttribute("href") ?? event.currentTarget.href);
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

/** Leads to another page from within text, such as a Finding mentioned in a sentence. */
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
        <Icon icon={ArrowUpRight} size={12} />
      </span>
      <span className={styles.hidden}> (opens in a new tab)</span>
    </a>
  );
}
