import { ArrowRight } from "lucide-react";

import { beforeAfter } from "../../../styled-system/recipes";
import { formatNumber } from "../figures/format.ts";
import { Icon } from "../icon/Icon.tsx";

const styles = beforeAfter();

/** How often something happened on one side of a change. */
interface Side {
  /** Where it happened, such as the sources in which an agent guessed. */
  shown: number;
  /** Where it could have happened, such as the sources in which a guess was possible. */
  cameUp: number;
}

export interface BeforeAfterProps {
  before: Side;
  after: Side;
}

/**
 * How often something happened before a change and after it, such as
 * "3 of 3 before → 1 of 4 after". Each side counts only where it could have
 * happened, and says so when it never came up.
 *
 * ## When to use
 *
 * - Showing what a change did in one line, such as under the title of an
 *   improvement or in a list of changes.
 *
 * ## Avoid
 *
 * - How widespread something is in one set: use `Occurrences`.
 * - Showing the counts alone. Say beside them what they count, and whether
 *   the difference is for better or worse, such as with a `Badge`.
 *
 * ## Accessibility
 *
 * - Read as one phrase, such as "3 of 3 before, 1 of 4 after". The arrow is
 *   hidden from assistive technologies.
 */
export const BeforeAfter = ({ before, after }: BeforeAfterProps) => (
  <span className={styles.root}>
    <OneSide {...before} when="before" />
    <span className={styles.spoken}>, </span>
    <Icon icon={ArrowRight} size={12} />
    <OneSide {...after} when="after" />
  </span>
);

const OneSide = ({ shown, cameUp, when }: Side & { when: string }) => (
  <span className={styles.side}>
    {cameUp === 0 ? (
      "never came up"
    ) : (
      <span className={styles.count}>
        {formatNumber(shown)} of {formatNumber(cameUp)}
      </span>
    )}{" "}
    {when}
  </span>
);
