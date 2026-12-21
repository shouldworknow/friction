import type { ReactNode } from "react";

import { comparisonList } from "../../../styled-system/recipes";
import { Difference, type DifferenceKind } from "../difference/Difference.tsx";
import { type EvidenceStrength, evidenceStrengths } from "../finding/FindingFacts.tsx";
import { mostSquares, Recurrence } from "../finding/Recurrence.tsx";

export interface ComparisonListRootProps {
  /** Names the list for assistive technologies, where a page shows more than one. */
  label?: string;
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
  /**
   * What the Comparison concludes: the Change made it better or worse, or the
   * Evidence can’t yet say. The strength of its Evidence qualifies it.
   */
  kind: DifferenceKind;
  /** How strongly the Evidence supports that conclusion. */
  strength: EvidenceStrength;
  /**
   * For each Run of the Baseline, in order, whether it showed the aspect.
   * Runs are numbered within each Investigation, so Run 3 here and Run 3 with
   * the Change are separate Runs.
   */
  baseline: boolean[];
  /** For each Run with the Change, in order, whether it showed the aspect. */
  changed: boolean[];
  /** What changed and why, including consequences beyond the original Finding. */
  children?: ReactNode;
}

const styles = comparisonList();

function Root({ label, children }: ComparisonListRootProps) {
  // A list for WebKit too, which stops announcing lists without markers.
  return (
    <ol role="list" aria-label={label} className={styles.root}>
      {children}
    </ol>
  );
}

function Runs({ runs, squares }: { runs: boolean[]; squares: boolean }) {
  // Without Runs yet, say so, rather than leave the term without a value.
  if (runs.length === 0) return <span className={styles.none}>No Runs</span>;
  return <Recurrence runs={runs} squares={squares} aligned />;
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
  // Both sides draw squares, or neither, so their counts line up.
  const squares = Math.max(baseline.length, changed.length) <= mostSquares;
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
          <Difference kind={kind} plain />{" "}
          <span>
            <span className={styles.figure}>{evidenceStrengths[strength]}</span> evidence
          </span>
        </span>
      </div>
      <dl className={styles.recurrence}>
        <dt className={styles.term}>Baseline</dt>
        <dd className={styles.detail}>
          <Runs runs={baseline} squares={squares} />
        </dd>
        <dt className={styles.term}>With the Change</dt>
        <dd className={styles.detail}>
          <Runs runs={changed} squares={squares} />
        </dd>
      </dl>
      {children != null && <div className={styles.explanation}>{children}</div>}
    </li>
  );
}

/**
 * How each aspect of an Experience differs after a Change, compared with the
 * Baseline: whether it's an Improvement, a Regression or inconclusive, how
 * strong the Evidence is, and the Runs that showed it before and after.
 */
export const ComparisonList = { Root, Item };
