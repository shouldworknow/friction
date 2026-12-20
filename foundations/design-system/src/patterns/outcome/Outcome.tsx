import { TrendingDown, TrendingUp, TrendingUpDown } from "lucide-react";

import { Badge } from "../../components/badge/Badge.tsx";

/** How an aspect of an Actor's Experience changed in a Comparison. */
export type OutcomeKind = "improvement" | "regression" | "inconclusive";

export interface OutcomeProps {
  outcome: OutcomeKind;
}

const outcomes = {
  improvement: { label: "Improvement", icon: TrendingUp },
  regression: { label: "Regression", icon: TrendingDown },
  inconclusive: { label: "Inconclusive", icon: TrendingUpDown },
} as const;

/**
 * Whether a difference in a Comparison is an Improvement, a Regression or
 * inconclusive, told apart by label, shape and color.
 */
export function Outcome({ outcome }: OutcomeProps) {
  const { label, icon } = outcomes[outcome];
  return (
    <Badge tone={outcome} icon={icon}>
      {label}
    </Badge>
  );
}
