import { Fragment } from "react";

import { citation } from "../../../styled-system/recipes";
import { useFollow } from "../../components/link/Link.tsx";
import { Tooltip } from "../../components/tooltip/Tooltip.tsx";

const styles = citation();

export interface CitedEvidence {
  /**
   * The evidence briefly, as shown, such as "R2 S14" for step 14 of run 2,
   * or, after the first, only what differs, such as "S16".
   */
  label: string;
  /** The evidence in full, such as "Run 2, step 14", shown while it's hovered or focused. */
  name: string;
  /** Where the evidence is, such as the evidence pane opened at it. */
  href: string;
  /** Whether it's the evidence shown beside the statement. */
  current?: boolean;
}

export interface CitationProps {
  /**
   * What it cites: one piece of evidence, or several of one source, such as
   * steps of one run, the first in full and the rest by what differs.
   */
  evidence: readonly [CitedEvidence, ...CitedEvidence[]];
}

/**
 * Cites the evidence for a statement in parentheses, as in writing, such as
 * (R2 S14), or (R2 S15, S16) for two steps of one run, each with its full
 * name in a tooltip.
 *
 * ## When to use
 *
 * - Citing the evidence for a statement, such as an observation or a
 *   finding, right after what it supports, following a space.
 * - Several pieces of one source, such as steps of one run, in one citation:
 *   name the source once, in the first, such as "R2 S15", then "S16".
 * - **Current** for the evidence shown beside the statement.
 *
 * Give each piece's label briefly, and its name in full, such as "Run 2,
 * step 14". Copying the statement copies what's shown.
 *
 * ## Avoid
 *
 * - Leading anywhere but to evidence: use a `Link`.
 * - Evidence of different sources in one citation, such as steps of two
 *   runs: cite each where it supports the statement.
 *
 * ## Accessibility
 *
 * - Each piece is a link named by both forms, the brief one first, such as
 *   "R2 S14, Run 2, step 14", so a person can say what they see.
 * - Its tooltip shows its full name while it's hovered or focused, and is
 *   hidden from assistive technologies, which hear the name on the link.
 * - Focus tints and underlines it. The current one is filled, outlined in
 *   forced colors, and marked as current for assistive technologies.
 */
export function Citation({ evidence }: CitationProps) {
  const follow = useFollow();
  return (
    <span className={styles.root}>
      (
      {evidence.map(({ label, name, href, current = false }, index) => (
        <Fragment key={href}>
          {index > 0 && ", "}
          <Tooltip label={name}>
            <a
              href={href}
              onClick={follow}
              aria-label={`${label}, ${name}`}
              aria-current={current ? "true" : undefined}
              className={styles.link}
            >
              {label}
            </a>
          </Tooltip>
        </Fragment>
      ))}
      )
    </span>
  );
}
