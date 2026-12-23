import type { ReactNode } from "react";

import { properties } from "../../../styled-system/recipes";
import { Heading } from "../text/Text.tsx";

const styles = properties();

export interface PropertiesRootProps {
  /** `Properties.Item`s, in the order a person looks for them. */
  children: ReactNode;
}

export interface PropertiesSectionsProps {
  /** A `Properties.Section` for each group of values. */
  children: ReactNode;
}

export interface PropertiesSectionProps {
  /** Names the group, above its values, such as "Model". */
  title: string;
  /** Its heading's level, beneath the one around it. */
  level?: 2 | 3 | 4;
  /** `Properties.Item`s. */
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
 * actor or a run's model and duration. Build it from a `Root` holding an
 * `Item` for each value, with its label.
 *
 * ## When to use
 *
 * - Describing one thing by its values, such as an actor's configuration.
 *
 * Its values can be of any kind, such as a name, a `Count` or a `Duration`.
 * Put them in the order a person looks for them. Labels line up in a column,
 * so values are easy to find. A long value wraps beside its label, and a long
 * label wraps, leaving its value the room.
 *
 * Where values fall into groups, such as by what they're about, put each
 * group in a `Section`, under its title, within `Sections`, where labels
 * line up throughout.
 *
 * ## Avoid
 *
 * - Comparing the same values across several things, such as the runs of an
 *   investigation: use `Table`.
 *
 * ## Accessibility
 *
 * - A description list: assistive technologies hear each label as a term and
 *   its value as its definition. In sections, a list under each heading.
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

function Sections({ children }: PropertiesSectionsProps) {
  return <div className={styles.sections}>{children}</div>;
}

function Section({ title, level = 3, children }: PropertiesSectionProps) {
  return (
    <section className={styles.section}>
      <div className={styles.title}>
        <Heading level={level} size={14}>
          {title}
        </Heading>
      </div>
      <dl className={styles.list}>{children}</dl>
    </section>
  );
}

/** Labelled values that describe something. `Root` says how to use it. */
export const Properties = { Root, Item, Sections, Section };
