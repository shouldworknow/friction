import type { ReactNode } from "react";

import { timeline } from "../../../styled-system/recipes";

export interface TimelineRootProps {
  /** What the Steps are of, such as "Steps of Run 2", where nothing around them says. */
  label?: string;
  /** The Steps, in the order they happened. */
  children: ReactNode;
}

export interface TimelineStepProps {
  /** Where a citation of the Step leads, such as "run-2-step-14". */
  id?: string;
  /** The Step's place in the Run, counting from 1. */
  number: number;
  /** When it happened, as shown, such as "14:03:12". */
  time: string;
  /** When it happened, machine-readable, such as "2027-01-02T14:03:12Z". */
  dateTime?: string;
  /**
   * What happened, shortened by Friction: a call or what was said. Mark what
   * it leaves out with "…", as in `create_cycle(team: "web", …)`, since it
   * reads as the Actor's own. It shows on two lines at most; the Step's
   * Records hold the rest verbatim.
   */
  summary: string;
  /** Sets a call in code, and what was said as a quote. */
  format?: "code" | "quote";
  /** Where the Step opens, such as the address of its citation. */
  href?: string;
  /** Whether it's the Step shown open, such as the one a citation leads to. */
  current?: boolean;
  /** What the Step shows when open: its Records, such as a request and its response, or a message in full. */
  children?: ReactNode;
}

function Root({ label, children }: TimelineRootProps) {
  return (
    // A list for WebKit too, which stops announcing lists without markers.
    <ol role="list" aria-label={label} className={timeline().root}>
      {children}
    </ol>
  );
}

function Step({
  id,
  number,
  time,
  dateTime,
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
      <Row href={href} aria-current={current ? "true" : undefined} className={styles.row}>
        <span className={styles.number}>{number}</span>
        {format === "quote" ? (
          <q className={styles.summary}>{summary}</q>
        ) : (
          <code className={styles.summary}>{summary}</code>
        )}
        <time dateTime={dateTime} className={styles.time}>
          {time}
        </time>
      </Row>
      {current && children != null && <div className={styles.details}>{children}</div>}
    </li>
  );
}

/**
 * The Steps of a Run in the order they happened, each with its number, what
 * happened and when. The current Step, such as the one a citation leads to,
 * opens to show its Records. Opening another Step is up to the page its link
 * leads to.
 */
export const Timeline = { Root, Step };
