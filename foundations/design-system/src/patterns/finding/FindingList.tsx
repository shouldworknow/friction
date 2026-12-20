import { type ReactNode, useId } from "react";

import { findingList } from "../../../styled-system/recipes";
import { FindingFacts, type FindingFactsProps } from "./FindingFacts.tsx";

const styles = findingList();

export interface FindingListRootProps {
  /** What the Findings are, such as those a Recommendation is based on, where nothing around them says. */
  label?: string;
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

function Root({ label, children }: FindingListRootProps) {
  // A list for WebKit too, which stops announcing lists without markers.
  return (
    <ol role="list" aria-label={label} className={styles.root}>
      {children}
    </ol>
  );
}

function Item({ title, href, current, ...facts }: FindingListItemProps) {
  const id = useId();
  // Named by its title, so the name stays short, and described by its facts.
  return (
    <li className={styles.item}>
      <a
        href={href}
        aria-current={current ? "page" : undefined}
        aria-describedby={id}
        className={styles.link}
      >
        <span className={styles.title}>{title}</span>
        <span id={id} aria-hidden="true">
          <FindingFacts {...facts} size="compact" />
        </span>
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
