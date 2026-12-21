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
 * what it holds, and what narrows it. Use it where the content has no main
 * heading of its own: a pattern that stands as a page's content, such as
 * `Finding`, brings its own. The page's actions sit in `Shell.Header`.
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
