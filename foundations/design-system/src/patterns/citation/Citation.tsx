import { Fragment } from "react";

import { citation } from "../../../styled-system/recipes";
import { useFollow } from "../../components/link/Link.tsx";
import { Tooltip } from "../../components/tooltip/Tooltip.tsx";

const styles = citation();

export interface CitedEvidence {
  /** The piece briefly, as shown, such as "S14" for step 14 of a run, or "R2 S14" without a source. */
  label: string;
  /** The piece in full, such as "step 14", or "Run 2, step 14" without a source. */
  name: string;
  /** Where it is, such as the evidence pane opened at it. */
  href: string;
  /** Whether it's the evidence shown beside the statement. */
  current?: boolean;
}

export interface CitationProps {
  /**
   * Where the evidence comes from, such as a run, which the citation names
   * once, before its first piece: "R2", in full "Run 2".
   */
  source?: { label: string; name: string };
  /** What it cites: one piece, or several of one source, such as steps of a run. */
  evidence: readonly CitedEvidence[];
  /** Whether the source is gone, so that nothing it cites can be opened any more. */
  removed?: boolean;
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
 * - Several pieces of one source, such as steps of one run, in one citation,
 *   with the `source` named once, before the first.
 * - **Current** for the evidence shown beside the statement.
 * - **Removed** once its source is gone, so a statement still shows what it
 *   rested on. Say near the statement what that means for it, in a `Notice`.
 *
 * Give each piece's label briefly, such as "S14", and its name in full, such
 * as "step 14", and the source's the same way, such as "R2" and "Run 2".
 * Copying the statement copies what's shown. A long citation breaks after a
 * comma, never within a piece.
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
 * - A removed one is struck through and says "removed" after it to assistive
 *   technologies, in full, such as "Run 2, step 14, removed".
 */
export function Citation({ removed = false, ...cited }: CitationProps) {
  return removed ? <Removed {...cited} /> : <Links {...cited} />;
}

type PartProps = Pick<CitationProps, "source" | "evidence">;

function Removed({ source, evidence }: PartProps) {
  const written = (of: "label" | "name", before = "", between = " ") =>
    `${before}${before && between}${evidence.map((piece) => piece[of]).join(", ")}`;
  return (
    <span
      role="img"
      aria-label={`${written("name", source?.name, ", ")}, removed`}
      className={styles.removed}
    >
      ({written("label", source?.label)})
    </span>
  );
}

function Links({ source, evidence }: PartProps) {
  const follow = useFollow();
  const last = evidence.length - 1;
  return (
    <span className={styles.root}>
      {evidence.map(({ label, name, href, current = false }, index) => {
        const shown = index === 0 && source ? `${source.label} ${label}` : label;
        const full = source ? `${source.name}, ${name}` : name;
        return (
          <Fragment key={label}>
            <span className={styles.piece}>
              {index === 0 && "("}
              <Tooltip label={full}>
                <a
                  href={href}
                  onClick={follow}
                  aria-label={`${shown}, ${full}`}
                  aria-current={current ? "true" : undefined}
                  className={styles.link}
                >
                  {shown}
                </a>
              </Tooltip>
              {index === last ? ")" : ","}
            </span>
            {index < last && " "}
          </Fragment>
        );
      })}
    </span>
  );
}
