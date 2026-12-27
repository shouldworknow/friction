import { Badge } from "@friction/design-system";
import { TrendingDown, TrendingUp } from "lucide-react";
import type { Difference } from "../../contract.ts";
import { count as counted } from "../sources/words.ts";

interface EffectBadgeProps {
  effect: Difference["effect"];
  /** How many, in a table, where the badge goes without its tint. */
  count?: number;
}

/** Whether a change made something better or worse, made no difference, or nobody can tell. */
export function EffectBadge({ effect, count }: EffectBadgeProps) {
  const { name, ...looks } = effects[effect];
  return (
    <Badge {...looks} plain={count !== undefined}>
      {"tone" in looks && count !== undefined ? counted(count, name.toLowerCase()) : name}
    </Badge>
  );
}

const effects = {
  improvement: { tone: "better", icon: TrendingUp, name: "Improvement" },
  regression: { tone: "worse", icon: TrendingDown, name: "Regression" },
  unchanged: { name: "No change" },
  unclear: { name: "Can’t tell" },
} as const;
