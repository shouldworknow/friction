import type { ReactNode, Ref } from "react";

import { pageHeader } from "../../../styled-system/recipes";
import { Heading } from "../text/Text.tsx";

const styles = pageHeader();

export interface PageHeaderProps {
  /** The page's name, such as "Findings". */
  title: string;
  /** What the page holds, in a sentence. */
  description?: string;
  /** What narrows the content beneath, such as `Tabs` or a `FilterBar`. */
  children?: ReactNode;
  /**
   * The page's heading, to focus once the page shows after following a link
   * within the application, so assistive technologies announce it.
   */
  ref?: Ref<HTMLElement>;
}

/**
 * The top of a page's content: its name, which is the page's main heading,
 * what it holds, and what narrows it.
 *
 * ## When to use
 *
 * - At the top of `Shell.Main`, on a page with nothing above it that needs
 *   more than a name, such as a sentence on what it holds. The shell's header
 *   then holds only its actions. Otherwise `Breadcrumbs` there name the page.
 * - With what narrows the content beneath it, such as `Tabs` or a
 *   `FilterBar`.
 *
 * Say what the page holds in its description, in a sentence. Once the page
 * shows after following a link within the application, focus its heading
 * through its `ref`.
 *
 * ## Avoid
 *
 * - A page that `Breadcrumbs` name already, or whose content brings its own
 *   main heading: leave it out, so the page has one name.
 * - The page's actions: they sit in `Shell.Header`.
 * - A section within the page: use a `Heading`.
 *
 * ## Accessibility
 *
 * - Its name is a level 1 heading, the page's main heading.
 * - A script can focus the heading, so assistive technologies announce the
 *   new page and the keyboard continues from there. It isn't in the tab
 *   order, and shows no focus, since the page around it has changed visibly.
 */
export function PageHeader({ title, description, children, ref }: PageHeaderProps) {
  return (
    <div className={styles.root}>
      <div className={styles.heading}>
        <Heading level={1} {...(ref && { ref })} tabIndex={-1}>
          {title}
        </Heading>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {children}
    </div>
  );
}
