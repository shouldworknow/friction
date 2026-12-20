import type { ReactNode } from "react";

import { comparisonList } from "../../../styled-system/recipes";
import { Difference, type DifferenceKind } from "../difference/Difference.tsx";
import type { EvidenceStrength } from "../finding/FindingFacts.tsx";
import { Recurrence } from "../finding/Recurrence.tsx";

export interface ComparisonListRootProps {
  /** The differences, the most consequential first. */
  children: ReactNode;
}

export interface ComparisonListItemProps {
  /**
   * The aspect of the Experience that differs, as what was seen, such as
   * "Agents plan against an end date the server changed".
   */
  aspect: string;
  /** Where the aspect leads, such as its Finding. */
  href?: string;
  /** Whether the Change made it better, worse, or the Evidence can't yet say. */
  kind: DifferenceKind;
  /** How strongly the Evidence supports the difference: strong, or only a promising sign. */
  strength: EvidenceStrength;
  /** For each Run of the Baseline, in order, whether it showed the aspect. */
  baseline: boolean[];
  /** For each Run with the Change, in order, whether it showed the aspect. */
  changed: boolean[];
  /** What changed and why, including consequences beyond the original Finding. */
  children?: ReactNode;
}

const strengths = { strong: "Strong", moderate: "Moderate", weak: "Weak" } as const;

const styles = comparisonList();

function Root({ children }: ComparisonListRootProps) {
  // A list for WebKit too, which stops announcing lists without markers.
  return (
    <ol role="list" className={styles.root}>
      {children}
    </ol>
  );
}

function Item({
  aspect,
  href,
  kind,
  strength,
  baseline,
  changed,
  children,
}: ComparisonListItemProps) {
  return (
    <li className={styles.item}>
      <div className={styles.header}>
        {href ? (
          <a href={href} className={styles.aspect}>
            {aspect}
          </a>
        ) : (
          <span className={styles.aspect}>{aspect}</span>
        )}
        <span className={styles.facts}>
          <Difference kind={kind} plain />
          <span>
            <span className={styles.figure}>{strengths[strength]}</span> evidence
          </span>
        </span>
      </div>
      <dl className={styles.recurrence}>
        <dt className={styles.term}>Baseline</dt>
        <dd className={styles.detail}>
          <Recurrence runs={baseline} />
        </dd>
        <dt className={styles.term}>With the Change</dt>
        <dd className={styles.detail}>
          <Recurrence runs={changed} />
        </dd>
      </dl>
      {children && <div className={styles.explanation}>{children}</div>}
    </li>
  );
}

/**
 * How each aspect of an Experience differs after a Change, compared with the
 * Baseline: whether it's an Improvement, a Regression or inconclusive, how
 * strong the Evidence is, and the Runs that showed it before and after.
 */
export const ComparisonList = { Root, Item };
