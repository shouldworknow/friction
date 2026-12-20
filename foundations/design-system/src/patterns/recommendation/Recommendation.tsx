import { type ReactNode, createElement, useId } from "react";

import { recommendation } from "../../../styled-system/recipes";
import { FindingList, type FindingListItemProps } from "../finding/FindingList.tsx";

export interface RecommendationProps {
  /** What to do, as an action, such as "Say when the server changes a requested date". */
  heading: string;
  /** The heading's level, which keeps the outline meaningful. */
  level: 2 | 3 | 4;
  /** Why it would help, and what it would change. */
  children: ReactNode;
  /** The Findings it's based on, most important first. */
  basis: FindingListItemProps[];
  /** What a person can do next, such as compare the Experience after making the Change. */
  action?: ReactNode;
}

const styles = recommendation();

/**
 * A course of action Friction suggests, marked as its interpretation. It says
 * why it would help and leads to the Findings it's based on, with how
 * widespread and well supported each is.
 */
export function Recommendation({ heading, level, children, basis, action }: RecommendationProps) {
  const id = useId();
  return (
    <article aria-labelledby={id} className={styles.root}>
      <p className={styles.author}>Friction’s recommendation</p>
      {createElement(`h${level}`, { id, className: styles.heading }, heading)}
      <div className={styles.explanation}>{children}</div>
      <div className={styles.basis}>
        <p className={styles.label}>Based on</p>
        <FindingList.Root>
          {basis.map((finding) => (
            <FindingList.Item key={finding.href} {...finding} />
          ))}
        </FindingList.Root>
      </div>
      {action && <div className={styles.action}>{action}</div>}
    </article>
  );
}
