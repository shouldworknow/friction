import { findingFacts } from "../../../styled-system/recipes";
import { Recurrence } from "./Recurrence.tsx";

/** How strongly the Evidence supports a Finding, in words rather than a score. */
export type EvidenceStrength = "strong" | "moderate" | "weak";

export interface FindingFactsProps {
  /** For each Run, in order, whether it showed the Finding, when it comes from Runs. */
  runs?: boolean[];
  strength: EvidenceStrength;
  /** How many Observations support the Finding, where there's room to say. */
  observations?: number;
  /** `compact` for a list of Findings. */
  size?: "regular" | "compact";
}

/** How each strength of Evidence reads, before "evidence". */
export const evidenceStrengths = { strong: "Strong", moderate: "Moderate", weak: "Weak" } as const;

/**
 * How widespread a Finding is and how strong its Evidence, side by side:
 * the Runs that showed it, the strength of its Evidence and how many
 * Observations support it. No single score stands in for them.
 */
export function FindingFacts({
  runs,
  strength,
  observations,
  size = "regular",
}: FindingFactsProps) {
  const styles = findingFacts({ size });
  return (
    <ul className={styles.root}>
      {runs && runs.length > 0 && (
        <li className={styles.fact}>
          {/* A list repeats facts for each Finding, so the count says enough there. */}
          <Recurrence runs={runs} brief={size === "compact"} />
        </li>
      )}
      <li className={styles.fact}>
        <span>
          <span className={styles.figure}>{evidenceStrengths[strength]}</span> evidence
        </span>
      </li>
      {observations !== undefined && (
        <li className={styles.fact}>
          <span>
            <span className={styles.figure}>{observations}</span>{" "}
            {observations === 1 ? "Observation" : "Observations"}
          </span>
        </li>
      )}
    </ul>
  );
}
