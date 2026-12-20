import { TrendingDown, TrendingUp, TrendingUpDown } from "lucide-react";

import { badge } from "../../../styled-system/recipes";
import { Icon } from "../../components/icon/Icon.tsx";

/** How an aspect of an Actor's Experience differs in a Comparison. */
export type DifferenceKind = "improvement" | "regression" | "inconclusive";

export interface DifferenceProps {
  kind: DifferenceKind;
}

const kinds = {
  improvement: { label: "Improvement", icon: TrendingUp },
  regression: { label: "Regression", icon: TrendingDown },
  inconclusive: { label: "Inconclusive", icon: TrendingUpDown },
} as const;

/**
 * Whether a difference in a Comparison is an Improvement, a Regression or
 * inconclusive, told apart by label, shape and color. A badge in the tone of
 * its kind, which only a Difference uses, so its color never goes without
 * its shape.
 */
export function Difference({ kind }: DifferenceProps) {
  const { label, icon } = kinds[kind];
  return (
    <span className={badge({ tone: kind })}>
      <Icon icon={icon} size={12} />
      {label}
    </span>
  );
}
