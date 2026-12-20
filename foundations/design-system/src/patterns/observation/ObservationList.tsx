import { Fragment, type ReactNode } from "react";

import { observationList } from "../../../styled-system/recipes";
import { Citation, type CitationProps } from "../citation/Citation.tsx";

export interface ObservationListRootProps {
  /** The Observations, in the order that best tells what happened. */
  children: ReactNode;
}

export interface ObservationListItemProps {
  /**
   * What was observed, stated plainly and no wider than the Records it cites,
   * such as "In Run 2, the server stored 22 January as the end date". It can
   * quote a Record, set as one with `Text variant="record"`, or be something
   * expected that didn't happen, where the Records are complete enough to
   * establish it.
   */
  children: ReactNode;
  /** The Evidence that shows it, such as Steps of the Runs it covers. At least one. */
  citations: [CitationProps, ...CitationProps[]];
}

const styles = observationList();

function Root({ children }: ObservationListRootProps) {
  // A list for WebKit too, which stops announcing lists without markers.
  return (
    <ul role="list" className={styles.root}>
      {children}
    </ul>
  );
}

function Item({ children, citations }: ObservationListItemProps) {
  return (
    <li className={styles.item}>
      {children}
      {citations.map((citation) => (
        // Spaces keep the citations apart for assistive technologies and copying.
        <Fragment key={citation.label}>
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
