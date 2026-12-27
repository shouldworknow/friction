import type { Ref } from "react";

import { breadcrumbs } from "../../../styled-system/recipes";
import { useFollow } from "../link/Link.tsx";
import { Heading } from "../text/Text.tsx";

export interface Breadcrumb {
  label: string;
  href: string;
}

export interface BreadcrumbsProps {
  /** The steps above the current page, from the top down. A page at the top has none. */
  trail?: readonly Breadcrumb[];
  /** The current page's name, which is its main heading. */
  current: string;
  /**
   * The page's heading, to focus once the page shows after following a link
   * within the application, so assistive technologies announce it.
   */
  ref?: Ref<HTMLElement>;
}

const styles = breadcrumbs();

// Shortening a step no longer than this would save little and hide most of it.
const shortStep = 16;

/**
 * The page's name, which is its main heading, and where it sits, such as a
 * finding beneath its investigation. Each step above it is a link.
 *
 * ## When to use
 *
 * - At the start of `Shell.Header`, to name the page. A page within another,
 *   such as a finding within an investigation, has a `trail` leading to it. A
 *   page with nothing above it, such as a workspace's findings, has its name
 *   alone.
 *
 * Once the page shows after following a link within the application, focus
 * its heading through its `ref`. When space runs out, the trail stays on one
 * line: long steps above the current page shorten first, then the page's own
 * name down to its first words, then short steps.
 *
 * ## Avoid
 *
 * - Repeating the name in the page's content, which starts with what the page
 *   holds. A page with nothing above it that needs more than a name uses a
 *   `PageHeader` instead. A page within another keeps its trail, and starts its
 *   content with the sentence or filters it needs.
 * - Moving between the views of a workspace: use `Navigation`.
 * - Leading somewhere from within text: use a `Link`.
 *
 * ## Accessibility
 *
 * - The page's name is a level 1 heading, the page's main heading. A script
 *   can focus it, so assistive technologies announce the new page and the
 *   keyboard continues from there. It isn't in the tab order, and shows no
 *   focus, since the page around it has changed visibly.
 * - With a trail, a navigation landmark named "Breadcrumb", holding an ordered
 *   list of its steps. The current page isn't a link, and is marked as the
 *   current page.
 * - The separators between steps go unspoken.
 * - Focus tints and underlines a step's link.
 */
export function Breadcrumbs({ trail = [], current, ref }: BreadcrumbsProps) {
  const follow = useFollow();
  const name = (
    <Heading
      level={1}
      size={14}
      {...(ref && { ref })}
      tabIndex={-1}
      {...(trail.length > 0 && { "aria-current": "page" })}
    >
      {current}
    </Heading>
  );
  if (trail.length === 0) return <div className={styles.alone}>{name}</div>;
  return (
    <nav aria-label="Breadcrumb" className={styles.root}>
      <ol className={styles.list}>
        {trail.map(({ label, href }) => (
          <li
            key={href}
            data-long={label.length > shortStep ? "" : undefined}
            className={styles.item}
          >
            <a href={href} onClick={follow} className={styles.link}>
              {label}
            </a>
            <span aria-hidden="true" className={styles.separator}>
              /
            </span>
          </li>
        ))}
        <li className={styles.last}>{name}</li>
      </ol>
    </nav>
  );
}
