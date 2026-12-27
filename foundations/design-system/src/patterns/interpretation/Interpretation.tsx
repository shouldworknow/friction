import { type ReactNode, createElement } from "react";

import { interpretation } from "../../../styled-system/recipes";

export interface InterpretationRootProps {
  /** Marks it as not yet settled: a hypothesis, which its author names. */
  tentative?: boolean;
  children: ReactNode;
}

export interface InterpretationPartProps {
  /** What this part is about, such as "Why it matters", in its heading. */
  title: string;
  /** The heading's level, which keeps the outline meaningful. */
  level: 2 | 3 | 4;
  children: ReactNode;
}

/**
 * What Friction concluded, set apart from what it observed, such as why a
 * finding matters. Friction is named as its author above its parts, so a
 * developer can always tell interpretation from evidence. Build it from a
 * `Root` and a `Part` for each thing it's about.
 *
 * ## When to use
 *
 * - Friction's own writing about what it observed, such as why a finding
 *   matters. The heading of each `Part` says what it's about.
 * - Several conclusions about one thing, such as why a finding matters and
 *   what might help, as parts of one interpretation.
 * - **Tentative** for a hypothesis, whose author reads Friction's
 *   hypothesis, with a dashed edge.
 *
 * Set the level of its headings to fit the page's outline.
 *
 * ## Avoid
 *
 * - One interpretation right after another, which names Friction twice: use
 *   parts.
 * - What Friction observed, such as a request and its response: show it as
 *   a `Record`.
 * - An observation, which states plainly what happened: set it in `Reading`,
 *   without the accent.
 *
 * ## Accessibility
 *
 * - A region named by its author, "Friction’s interpretation". Each heading is
 *   only what its part is about, so moving between headings doesn't repeat
 *   the author.
 * - Forced colors keep its edge.
 */
function Root({ tentative = false, children }: InterpretationRootProps) {
  const styles = interpretation({ tentative });
  const author = tentative ? "Friction’s hypothesis" : "Friction’s interpretation";
  return (
    <section aria-label={author} className={styles.root}>
      <p className={styles.author}>{author}</p>
      {children}
    </section>
  );
}

const { part, heading } = interpretation();

/** One thing Friction concluded, such as why a finding matters, under its own heading. */
function Part({ title, level, children }: InterpretationPartProps) {
  return (
    <div className={part}>
      {createElement(`h${level}`, { className: heading }, title)}
      {children}
    </div>
  );
}

/** What Friction concluded, set apart from what it observed. `Root` says how to use it. */
export const Interpretation = { Root, Part };
