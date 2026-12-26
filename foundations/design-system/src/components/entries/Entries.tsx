import type { ReactNode } from "react";

import { entries } from "../../../styled-system/recipes";
import { useFollow } from "../link/Link.tsx";
import { WithinLink } from "../link/within.ts";
import { Heading } from "../text/Text.tsx";

const styles = entries();

export interface EntriesRootProps {
  /** Names the list for assistive technologies, such as "Findings". */
  label: string;
  /** An `Item` for each. */
  children: ReactNode;
}

export interface EntriesItemProps {
  title: string;
  /** Its title's level in the page's outline. */
  level: 2 | 3 | 4;
  /** Where it leads, such as the finding's page. The whole entry responds to the pointer. */
  href: string;
  /** What it says, in a sentence or two. */
  description: string;
  /** What tells it from the others at a glance, such as its `Occurrences`. */
  children?: ReactNode;
}

/**
 * Things to read about before opening one, such as the findings of an
 * investigation: a title that leads to each, and a sentence that says enough
 * to decide.
 *
 * ## When to use
 *
 * - Things a person tells apart by reading, such as findings, whose titles are
 *   sentences.
 *
 * Its words line up with the heading above it. What tells an entry from the
 * others at a glance, such as its `Occurrences`, sits at its end, or beneath
 * its words where space runs out.
 *
 * ## Avoid
 *
 * - Values to compare across rows, such as when each run started: use a
 *   `Table`.
 *
 * ## Accessibility
 *
 * - A named list, in which each entry's title is a heading and a link, so
 *   people can move between entries by either. The title alone names the
 *   link, though the whole entry responds to the pointer.
 */
function Root({ label, children }: EntriesRootProps) {
  return (
    <ul role="list" aria-label={label} className={styles.root}>
      {children}
    </ul>
  );
}

/** One of the entries. Its title leads to it. */
function Item({ title, level, href, description, children }: EntriesItemProps) {
  const follow = useFollow();
  return (
    <li className={styles.item}>
      <div className={styles.words}>
        <Heading level={level} size={16}>
          <a href={href} onClick={follow} className={styles.link}>
            {title}
          </a>
        </Heading>
        <p className={styles.description}>{description}</p>
      </div>
      {children !== undefined && (
        <div className={styles.aside}>
          <WithinLink value={true}>{children}</WithinLink>
        </div>
      )}
    </li>
  );
}

/** Things to read about before opening one, such as findings. `Root` says how to use it. */
export const Entries = { Root, Item };
