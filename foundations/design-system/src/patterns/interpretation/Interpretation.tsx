import { type ReactNode, createElement } from "react";

import { interpretation } from "../../../styled-system/recipes";

export interface InterpretationProps {
  /** What the interpretation is about, such as "Why it matters". */
  heading: string;
  /** The heading's level, which keeps the outline meaningful. */
  level: 2 | 3 | 4;
  /** Marks it as not yet settled: a Hypothesis, which its author names. */
  tentative?: boolean;
  children: ReactNode;
}

/**
 * What Friction concluded, set apart from what it observed, such as why a
 * Finding matters. Friction is named as its author above its heading, so a
 * developer can always tell interpretation from Evidence.
 *
 * ## When to use
 *
 * - Friction's own writing about what it observed, such as why a Finding
 *   matters or what might help. Its heading says what it's about.
 * - **Tentative** for a Hypothesis, whose author reads Friction's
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
 * - A region named by its author and heading, such as "Friction’s
 *   interpretation: Why it matters". Its heading is only what it's about, so
 *   moving between headings doesn't repeat the author.
 * - Forced colors keep its edge.
 */
export function Interpretation({
  heading,
  level,
  tentative = false,
  children,
}: InterpretationProps) {
  const styles = interpretation({ tentative });
  const author = tentative ? "Friction’s hypothesis" : "Friction’s interpretation";
  return (
    // Named after its author and heading, which a heading alone leaves out.
    <section aria-label={`${author}: ${heading}`} className={styles.root}>
      <div>
        <p className={styles.author}>{author}</p>
        {createElement(`h${level}`, { className: styles.heading }, heading)}
      </div>
      {children}
    </section>
  );
}
