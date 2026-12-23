import { breadcrumbs } from "../../../styled-system/recipes";
import { useFollow } from "../link/Link.tsx";

export interface Breadcrumb {
  label: string;
  href: string;
}

export interface BreadcrumbsProps {
  /** The steps above the current page, from the top down. */
  trail: Breadcrumb[];
  /** The current page's name. */
  current: string;
}

const styles = breadcrumbs();

/**
 * Where a view sits, from the investigation down to the current page, such as
 * a finding. Each step above it is a link.
 *
 * ## When to use
 *
 * - At the start of `Shell.Header`, on a page within another, such as a
 *   finding within an investigation.
 *
 * When space runs out, the trail stays on one line: the current page
 * shortens first, down to a readable length, then the steps above it.
 *
 * ## Avoid
 *
 * - A page with nothing above it: leave the trail out.
 * - Moving between the views of a workspace: use `Navigation`.
 * - Leading somewhere from within text: use a `Link`.
 *
 * ## Accessibility
 *
 * - A navigation landmark named "Breadcrumb", holding an ordered list of its
 *   steps.
 * - The current page isn't a link, and is marked as the current page.
 * - The separators between steps go unspoken.
 * - Focus tints and underlines a step's link.
 */
export function Breadcrumbs({ trail, current }: BreadcrumbsProps) {
  const follow = useFollow();
  return (
    <nav aria-label="Breadcrumb" className={styles.root}>
      <ol className={styles.list}>
        {trail.map(({ label, href }) => (
          <li key={href} className={styles.item}>
            <a href={href} onClick={follow} className={styles.link}>
              {label}
            </a>
            <span aria-hidden="true" className={styles.separator}>
              /
            </span>
          </li>
        ))}
        <li className={styles.last}>
          <span aria-current="page" className={styles.current}>
            {current}
          </span>
        </li>
      </ol>
    </nav>
  );
}
