import { type ReactNode, useId } from "react";

import { record } from "../../../styled-system/recipes";

export interface RecordProps {
  /** What the Record captures, such as "Request" or "Message". */
  label: string;
  /**
   * Where it came from, such as "Run 2, step 14". A link can lead to the
   * surrounding interactions. Leave it out where the surroundings say, as
   * within a step of a Run.
   */
  origin?: ReactNode;
  /** The captured content, exactly as it was. */
  children: string;
}

const styles = record();

/**
 * Part of an Experience, exactly as captured, such as a request or the
 * response it received. Its line breaks and spacing stay as they were, and its
 * caption says what it is and where it came from.
 */
export function Record({ label, origin, children }: RecordProps) {
  const id = useId();
  return (
    // Named after its caption, which not every assistive technology does unprompted.
    <figure aria-labelledby={id} className={styles.root}>
      <figcaption id={id} className={styles.caption}>
        <span className={styles.label}>{label}</span>
        {origin && (
          <>
            {" · "}
            <span>{origin}</span>
          </>
        )}
      </figcaption>
      <pre className={styles.content}>
        <code>{children}</code>
      </pre>
    </figure>
  );
}
