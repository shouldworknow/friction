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
 * Where a view sits, from the Investigation down to the current page, such as
 * a Finding. Each step above it is a link; the current page shortens when
 * space runs out.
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
