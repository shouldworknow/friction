import { Badge } from "@friction/design-system";
import { TrendingDown, TrendingUp } from "lucide-react";
import type { Difference } from "../../contract.ts";

interface EffectBadgeProps {
  effect: Difference["effect"];
  /** How many, in a table, where the badge goes without its tint. */
  count?: number;
}

/** Whether a change made something better or worse, or nobody can tell. */
export function EffectBadge({ effect, count }: EffectBadgeProps) {
  const plain = count !== undefined;
  if (effect === "unclear") return <Badge plain={plain}>Can’t tell</Badge>;
  const { tone, icon, name } = effects[effect];
  return (
    <Badge tone={tone} icon={icon} plain={plain}>
      {count === undefined ? name : `${count} ${name.toLowerCase()}${count === 1 ? "" : "s"}`}
    </Badge>
  );
}

const effects = {
  improvement: { tone: "better", icon: TrendingUp, name: "Improvement" },
  regression: { tone: "worse", icon: TrendingDown, name: "Regression" },
} as const;
