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

/**
 * Labelled values that describe something, such as the configuration of an
 * Actor or a Run's model and duration. Labels line up in a column, so values
 * are easy to find, and a long value wraps beside its label.
 */
export const Properties = { Root, Item };
