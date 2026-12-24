import { occurrences as occurrencesRecipe } from "../../../styled-system/recipes";
import { formatNumber, locale } from "../figures/format.ts";

export interface OccurrencesProps {
  /** For each of a set, in order, whether it showed something, such as a finding in each run. Without any, it shows nothing. */
  occurrences: boolean[];
  /** What each of the set is, such as "run". */
  unit: string;
  /** What more than one are, such as "runs". */
  plural: string;
  /**
   * Leaves out which ones for assistive technologies, where the count says
   * enough, such as in a list.
   */
  brief?: boolean;
  /**
   * Whether to draw a square for each. By default, only up to ten, past
   * which squares grow too wide to compare at a glance. Occurrences shown
   * together, such as before and after a change, should agree.
   */
  squares?: boolean;
  /**
   * Places the squares and the count in the columns of a surrounding grid,
   * so Occurrences shown one above another line up on both.
   */
  aligned?: boolean;
}

// Each is a square: filled where it showed something, outlined where it didn't.
const square = 8;
const gap = 2;
// Past this many, squares grow too wide to compare at a glance, so the count stands alone.
export const mostSquares = 10;

const list = new Intl.ListFormat(locale, { type: "conjunction" });

/**
 * How widespread something is across a set, such as a finding across the
 * runs of an investigation: a square for each, filled where it appeared, and
 * the count in words, such as "4 of 5 runs". Past ten, the count stands
 * alone. Without any in the set, it shows nothing.
 *
 * ## When to use
 *
 * - Showing how widespread something is, such as a finding across runs,
 *   without reducing it to a single score.
 * - **Brief** where the count says enough for assistive technologies, such
 *   as in a list.
 * - **Aligned**, in a surrounding grid, so Occurrences shown one above
 *   another line up on their squares and their counts.
 * - **Squares** set alike for Occurrences shown together, such as before
 *   and after a change, so they agree.
 *
 * ## Avoid
 *
 * - A count that isn't out of a set, such as the steps of a run: use `Count`.
 *
 * ## Accessibility
 *
 * - Its squares are an image named by which ones showed it, such as "Seen in
 *   runs 1, 2, 3 and 5", followed by the count in words. A brief one hides
 *   its squares from assistive technologies, leaving the count.
 * - Its squares are filled or outlined, in the text color, so they don't rely
 *   on color and forced colors keep them.
 */
export function Occurrences({
  occurrences,
  unit,
  plural,
  brief = false,
  squares = occurrences.length <= mostSquares,
  aligned = false,
}: OccurrencesProps) {
  if (occurrences.length === 0) return null;
  const styles = occurrencesRecipe({ aligned });
  const seen = occurrences.flatMap((shown, index) => (shown ? [`${index + 1}`] : []));
  const label =
    seen.length === 0
      ? `Seen in no ${plural}`
      : `Seen in ${seen.length === 1 ? unit : plural} ${list.format(seen)}`;
  return (
    <span className={styles.root}>
      {squares && (
        <Squares
          occurrences={occurrences}
          label={brief ? undefined : label}
          className={styles.squares}
        />
      )}
      <span>
        <span className={styles.count}>
          {formatNumber(seen.length)} of {formatNumber(occurrences.length)}
        </span>{" "}
        {occurrences.length === 1 ? unit : plural}
      </span>
    </span>
  );
}

function Squares({
  occurrences,
  label,
  className,
}: {
  occurrences: boolean[];
  label: string | undefined;
  className: string | undefined;
}) {
  const width = occurrences.length * square + (occurrences.length - 1) * gap;
  return (
    <svg
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      viewBox={`0 0 ${width} ${square}`}
      width={width}
      height={square}
      className={className}
    >
      {occurrences.map((shown, index) => {
        const x = index * (square + gap);
        return shown ? (
          <rect key={index} x={x} width={square} height={square} rx={1.5} fill="currentColor" />
        ) : (
          <rect
            key={index}
            x={x + 0.5}
            y={0.5}
            width={square - 1}
            height={square - 1}
            rx={1}
            fill="none"
            stroke="currentColor"
          />
        );
      })}
    </svg>
  );
}
