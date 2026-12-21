import { type ReactNode, useId } from "react";

import { formSection } from "../../../styled-system/recipes";
import { Heading } from "../text/Text.tsx";

const styles = formSection();

export interface FormSectionProps {
  /** Names what its fields set, such as "Access". */
  title: string;
  /** What they're for, or what changing them affects. */
  description?: string;
  /** Its heading's level in the page's outline. */
  level?: 2 | 3;
  /** Its fields, and any action that saves them, last. */
  children: ReactNode;
}

/**
 * A part of a longer form, such as a page of settings, with its name and what
 * it's for beside its fields once there's room, and above them otherwise.
 * Sections that follow one another divide where they meet.
 */
export function FormSection({ title, description, level = 2, children }: FormSectionProps) {
  const heading = useId();
  const hint = useId();
  // A group, rather than a landmark each: moving into its fields announces
  // its name and what it's for.
  return (
    <div
      role="group"
      aria-labelledby={heading}
      aria-describedby={description ? hint : undefined}
      className={styles.root}
    >
      <div className={styles.layout}>
        <div className={styles.header}>
          <Heading level={level} size={14} id={heading}>
            {title}
          </Heading>
          {description && (
            <p id={hint} className={styles.description}>
              {description}
            </p>
          )}
        </div>
        <div className={styles.fields}>{children}</div>
      </div>
    </div>
  );
}
