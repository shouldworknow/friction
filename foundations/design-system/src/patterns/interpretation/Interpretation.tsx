import { type ReactNode, createElement, useId } from "react";

import { interpretation } from "../../../styled-system/recipes";

export interface InterpretationProps {
  /** What the interpretation is about, such as "Why it matters". */
  heading: string;
  /** The heading's level, which keeps the outline meaningful. */
  level: 2 | 3 | 4;
  children: ReactNode;
}

const styles = interpretation();

/**
 * What Friction concluded, set apart from what it observed, such as why a
 * Finding matters. Its heading names Friction as the author, so a developer
 * can always tell interpretation from Evidence.
 */
export function Interpretation({ heading, level, children }: InterpretationProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={styles.root}>
      {createElement(
        `h${level}`,
        { id, className: styles.heading },
        heading,
        " · ",
        <span className={styles.author}>Friction’s interpretation</span>,
      )}
      {children}
    </section>
  );
}
