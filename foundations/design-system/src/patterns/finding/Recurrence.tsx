import { recurrence } from "../../../styled-system/recipes";

export interface RecurrenceProps {
  /** For each Run, in order, whether it showed what recurs, such as a Finding. */
  runs: boolean[];
}

const styles = recurrence();

// Each Run is a square: filled where it showed what recurs, outlined where it didn't.
const square = 8;
const gap = 2;

const list = new Intl.ListFormat("en", { type: "conjunction" });

function seenIn(runs: string[]): string {
  if (runs.length === 0) return "Seen in no Runs";
  return `Seen in ${runs.length === 1 ? "Run" : "Runs"} ${list.format(runs)}`;
}

/**
 * How widespread something is across the Runs of an Investigation, such as a
 * Finding: a square for each Run, filled where it appeared, and the count in
 * words. Assistive technologies hear which Runs showed it.
 */
export function Recurrence({ runs }: RecurrenceProps) {
  const seen = runs.flatMap((shown, index) => (shown ? [`${index + 1}`] : []));
  const width = runs.length * square + (runs.length - 1) * gap;
  return (
    <span className={styles.root}>
      <svg
        role="img"
        aria-label={seenIn(seen)}
        viewBox={`0 0 ${width} ${square}`}
        width={width}
        height={square}
        className={styles.runs}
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
      <span>
        <span className={styles.count}>
          {seen.length} of {runs.length}
        </span>{" "}
        {runs.length === 1 ? "Run" : "Runs"}
      </span>
    </span>
  );
}
