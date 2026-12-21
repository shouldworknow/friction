import { type ReactNode, createElement, useId } from "react";

import { interpretation } from "../../../styled-system/recipes";

export interface InterpretationProps {
  /** What the interpretation is about, such as "Why it matters". */
  heading: string;
  /** The heading's level, which keeps the outline meaningful. */
  level: 2 | 3 | 4;
  /** Marks it as not yet settled: a Hypothesis, which its heading names. */
  tentative?: boolean;
  children: ReactNode;
}

/**
 * What Friction concluded, set apart from what it observed, such as why a
 * Finding matters. Its heading names Friction as the author, so a developer
 * can always tell interpretation from Evidence.
 *
 * ## When to use
 *
 * - Friction's own writing about what it observed, such as why a Finding
 *   matters or what might help. Its heading says what it's about.
 * - **Tentative** for a Hypothesis, which its heading names as Friction's
 *   hypothesis, with a dashed edge.
 *
 * Set its heading's level to fit the page's outline.
 *
 * ## Avoid
 *
 * - What Friction observed, such as a request and its response: show it as
 *   a `Record`.
 * - An Observation, which states plainly what happened: set it in `Reading`,
 *   without the accent.
 *
 * ## Accessibility
 *
 * - A region named by its heading, with its author, such as "Why it matters
 *   · Friction’s interpretation".
 * - Forced colors keep its edge.
 */
export function Interpretation({
  heading,
  level,
  tentative = false,
  children,
}: InterpretationProps) {
  const id = useId();
  const styles = interpretation({ tentative });
  return (
    <section aria-labelledby={id} className={styles.root}>
      {createElement(
        `h${level}`,
        { id, className: styles.heading },
        heading,
        " · ",
        <span className={styles.author}>
          {tentative ? "Friction’s hypothesis" : "Friction’s interpretation"}
        </span>,
      )}
      {children}
    </section>
  );
}
