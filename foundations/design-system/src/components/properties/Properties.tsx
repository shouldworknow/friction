import type { ReactNode } from "react";

import { properties } from "../../../styled-system/recipes";

const styles = properties();

export interface PropertiesRootProps {
  /** `Properties.Item`s, in the order a person looks for them. */
  children: ReactNode;
}

export interface PropertiesItemProps {
  /** What the value is, such as "Model". */
  label: string;
  /** The value, such as a name, a `Count` or a `Duration`. */
  children: ReactNode;
}

/**
 * Labelled values that describe something, such as the configuration of an
 * Actor or a Run's model and duration. Build it from a `Root` holding an
 * `Item` for each value, with its label.
 *
 * ## When to use
 *
 * - Describing one thing by its values, such as an Actor's configuration.
 *
 * Its values can be of any kind, such as a name, a `Count` or a `Duration`.
 * Put them in the order a person looks for them. Labels line up in a column,
 * so values are easy to find. A long value wraps beside its label, and a long
 * label wraps, leaving its value the room.
 *
 * ## Avoid
 *
 * - Comparing the same values across several things, such as the Runs of an
 *   Investigation: use `Table`.
 *
 * ## Accessibility
 *
 * - A description list: assistive technologies hear each label as a term and
 *   its value as its definition.
 */
function Root({ children }: PropertiesRootProps) {
  return <dl className={styles.root}>{children}</dl>;
}

function Item({ label, children }: PropertiesItemProps) {
  return (
    <div className={styles.item}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{children}</dd>
    </div>
  );
}

/** Labelled values that describe something. `Root` says how to use it. */
export const Properties = { Root, Item };
