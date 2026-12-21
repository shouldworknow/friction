import { recurrence } from "../../../styled-system/recipes";

export interface RecurrenceProps {
  /** For each Run, in order, whether it showed what recurs, such as a Finding. Without Runs, it shows nothing. */
  runs: boolean[];
  /**
   * Leaves out which Runs for assistive technologies, where the count says
   * enough, such as in a list of Findings.
   */
  brief?: boolean;
  /**
   * Whether to draw a square for each Run. By default, only up to ten Runs,
   * past which squares grow too wide to compare at a glance. Recurrences
   * shown together, such as before and after a Change, should agree.
   */
  squares?: boolean;
  /**
   * Places the squares and the count in the columns of a surrounding grid,
   * so Recurrences shown one above another line up on both.
   */
  aligned?: boolean;
}

// Each Run is a square: filled where it showed what recurs, outlined where it didn't.
const square = 8;
const gap = 2;
// Past this many Runs, squares grow too wide to compare at a glance, so the count stands alone.
export const mostSquares = 10;

const list = new Intl.ListFormat("en", { type: "conjunction" });

function seenIn(runs: string[]): string {
  if (runs.length === 0) return "Seen in no Runs";
  return `Seen in ${runs.length === 1 ? "Run" : "Runs"} ${list.format(runs)}`;
}

/**
 * How widespread something is across the Runs of an Investigation, such as a
 * Finding: a square for each Run, filled where it appeared, and the count in
 * words. Assistive technologies hear which Runs showed it. Past ten Runs, the
 * count stands alone.
 */
export function Recurrence({
  runs,
  brief = false,
  squares = runs.length <= mostSquares,
  aligned = false,
}: RecurrenceProps) {
  if (runs.length === 0) return null;
  const styles = recurrence({ aligned });
  const seen = runs.flatMap((shown, index) => (shown ? [`${index + 1}`] : []));
  return (
    <span className={styles.root}>
      {squares && (
        <Squares runs={runs} label={brief ? undefined : seenIn(seen)} className={styles.runs} />
      )}
      <span>
        <span className={styles.count}>
          {seen.length} of {runs.length}
        </span>{" "}
        {runs.length === 1 ? "Run" : "Runs"}
      </span>
    </span>
  );
}

function Squares({
  runs,
  label,
  className,
}: {
  runs: boolean[];
  label: string | undefined;
  className: string | undefined;
}) {
  const width = runs.length * square + (runs.length - 1) * gap;
  return (
    <svg
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      viewBox={`0 0 ${width} ${square}`}
      width={width}
      height={square}
      className={className}
    >
      {runs.map((shown, index) => {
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
