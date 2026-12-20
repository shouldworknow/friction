import type { ReactNode } from "react";

import { timeline } from "../../../styled-system/recipes";

export interface TimelineRootProps {
  /** What the steps are of, such as "Steps of Run 2", where nothing around them says. */
  label?: string;
  /** The steps, in the order they happened. */
  children: ReactNode;
}

export interface TimelineStepProps {
  /** Where a citation of the step leads, such as "run-2-step-14". */
  id?: string;
  /** The step's place in the Run, counting from 1. */
  number: number;
  /** When it happened, such as "14:03:12". */
  time: string;
  /** What happened, in a line: a call as it was made, or what was said. */
  summary: string;
  /** Sets a call in code, and what was said as a quote. */
  format?: "code" | "quote";
  /** Where the step opens, such as the address of its citation. */
  href?: string;
  /** Whether it's the step shown open, such as the one a citation leads to. */
  current?: boolean;
  /** What the step shows when open, such as its Records. */
  children?: ReactNode;
}

function Root({ label, children }: TimelineRootProps) {
  return (
    <ol aria-label={label} className={timeline().root}>
      {children}
    </ol>
  );
}

function Step({
  id,
  number,
  time,
  summary,
  format = "code",
  href,
  current = false,
  children,
}: TimelineStepProps) {
  const styles = timeline({ format, current });
  const Row = href ? "a" : "div";
  return (
    <li id={id} className={styles.step}>
      <Row href={href} aria-current={current ? "step" : undefined} className={styles.row}>
        <span className={styles.number}>{number}</span>
        {format === "quote" ? (
          <q className={styles.summary}>{summary}</q>
        ) : (
          <code className={styles.summary}>{summary}</code>
        )}
        <time className={styles.time}>{time}</time>
      </Row>
      {current && children && <div className={styles.details}>{children}</div>}
    </li>
  );
}

/**
 * The steps of a Run in the order they happened, each with its number, what
 * happened and when. The current step, such as the one a citation leads to,
 * opens to show its Records.
 */
export const Timeline = { Root, Step };
