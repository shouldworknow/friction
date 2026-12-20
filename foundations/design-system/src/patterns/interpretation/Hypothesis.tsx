import type { ReactNode } from "react";

import { hypothesis } from "../../../styled-system/recipes";
import { Interpretation } from "./Interpretation.tsx";

export interface HypothesisProps {
  /** The explanation in brief, which tells it apart from others, such as "Agents trust a successful reply". */
  heading: string;
  /** The heading's level, which keeps the outline meaningful. */
  level: 2 | 3 | 4;
  /** The possible explanation. */
  children: ReactNode;
  /** The Evidence that would confirm it, such as what a further Run would show. */
  confirm: string;
  /** The Evidence that would refute it. */
  refute: string;
}

const styles = hypothesis();

/**
 * A possible explanation for a Finding, marked as Friction's hypothesis by
 * its heading and dashed edge. It says what Evidence would confirm or refute
 * it, so it can be investigated.
 */
export function Hypothesis({ heading, level, children, confirm, refute }: HypothesisProps) {
  return (
    <Interpretation heading={heading} level={level} tentative>
      {children}
      <dl className={styles.tests}>
        <div className={styles.test}>
          <dt className={styles.term}>Would confirm it</dt>
          <dd className={styles.detail}>{confirm}</dd>
        </div>
        <div className={styles.test}>
          <dt className={styles.term}>Would refute it</dt>
          <dd className={styles.detail}>{refute}</dd>
        </div>
      </dl>
    </Interpretation>
  );
}
