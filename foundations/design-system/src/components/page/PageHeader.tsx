import type { ReactNode } from "react";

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
}

/**
 * The top of a page's content: its name, what it holds, and what narrows it.
 * The page's actions sit in `Shell.Header`, beside where the page sits.
 */
export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <div className={styles.root}>
      <div className={styles.heading}>
        <Heading level={1}>{title}</Heading>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {children}
    </div>
  );
}
