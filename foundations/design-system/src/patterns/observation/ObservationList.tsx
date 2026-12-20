import { Fragment, type ReactNode } from "react";

import { observationList } from "../../../styled-system/recipes";
import { Citation, type CitationProps } from "../citation/Citation.tsx";

export interface ObservationListRootProps {
  /** The Observations, in the order that best tells what happened. */
  children: ReactNode;
}

export interface ObservationListItemProps {
  /**
   * What was observed, stated plainly, such as "The server stored 22 January
   * as the end date". It can be something expected that didn't happen, where
   * the Evidence establishes it.
   */
  children: string;
  /** The Evidence that shows it, such as the Steps of a Run. */
  citations: CitationProps[];
}

const styles = observationList();

function Root({ children }: ObservationListRootProps) {
  return <ul className={styles.root}>{children}</ul>;
}

function Item({ children, citations }: ObservationListItemProps) {
  return (
    <li className={styles.item}>
      {children}
      {citations.map((citation) => (
        // Spaces keep the citations apart for assistive technologies and copying.
        <Fragment key={citation.href}>
          {" "}
          <Citation {...citation} />
        </Fragment>
      ))}
    </li>
  );
}

/**
 * What was observed in an Experience, each statement plain, without
 * interpretation, and citing the Evidence that shows it.
 */
export const ObservationList = { Root, Item };
