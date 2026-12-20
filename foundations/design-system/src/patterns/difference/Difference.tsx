import { TrendingDown, TrendingUp, TrendingUpDown } from "lucide-react";

import { badge } from "../../../styled-system/recipes";
import { Icon } from "../../components/icon/Icon.tsx";

/** How an aspect of an Actor's Experience differs in a Comparison. */
export type DifferenceKind = "improvement" | "regression" | "inconclusive";

export interface DifferenceProps {
  kind: DifferenceKind;
  /** Drops the frame, for dense views such as a table of Comparisons. */
  plain?: boolean;
  /** How many differences of this kind there are, such as in a Comparison's summary. */
  count?: number;
}

const kinds = {
  improvement: { label: "Improvement", many: "Improvements", icon: TrendingUp },
  regression: { label: "Regression", many: "Regressions", icon: TrendingDown },
  inconclusive: { label: "Inconclusive", many: "inconclusive", icon: TrendingUpDown },
} as const;

/**
 * Whether a difference in a Comparison is an Improvement, a Regression or
 * inconclusive, told apart by label, shape and color. A badge in the tone of
 * its kind, which only a Difference uses, so its color never goes without
 * its shape.
 */
export function Difference({ kind, plain = false, count }: DifferenceProps) {
  const { label, many, icon } = kinds[kind];
  return (
    <span className={badge({ tone: kind, plain })}>
      <Icon icon={icon} size={12} />
      {count === undefined
        ? label
        : `${count} ${count === 1 && kind !== "inconclusive" ? label : many}`}
    </span>
  );
}
