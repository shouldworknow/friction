import type { ReactNode } from "react";

import { findingList } from "../../../styled-system/recipes";
import { FindingFacts, type FindingFactsProps } from "./FindingFacts.tsx";

const styles = findingList();

export interface FindingListRootProps {
  /** The Findings, most important first. */
  children: ReactNode;
}

export interface FindingListItemProps extends Pick<FindingFactsProps, "runs" | "strength"> {
  /** What was found, as a statement. */
  title: string;
  href: string;
  /** Whether the link leads to the page a person is on. */
  current?: boolean;
}

function Root({ children }: FindingListRootProps) {
  return <ol className={styles.root}>{children}</ol>;
}

function Item({ title, href, current, ...facts }: FindingListItemProps) {
  return (
    <li className={styles.item}>
      <a href={href} aria-current={current ? "page" : undefined} className={styles.link}>
        <span className={styles.title}>{title}</span>
        <FindingFacts {...facts} size="compact" />
      </a>
    </li>
  );
}

/**
 * Findings in order of importance, the most pressing first. Each leads to the
 * Finding, and says how widespread it is and how strong its Evidence. The
 * Finding itself says how many Observations support it.
 */
export const FindingList = { Root, Item };
