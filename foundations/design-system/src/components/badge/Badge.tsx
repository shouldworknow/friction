import { type BadgeVariant, badge } from "../../../styled-system/recipes";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";

export interface BadgeProps {
  /**
   * What the color means. The label says the same in words. A Difference has
   * its own tones, which it always pairs with a shape.
   */
  tone?: Extract<BadgeVariant["tone"], "neutral" | "interpretation">;
  /** Marks something not yet settled, such as a Hypothesis, with a dashed edge. */
  tentative?: boolean;
  /** A shape that tells kinds apart without relying on color. */
  icon?: LucideIcon;
  children: string;
}

/**
 * A short label that classifies something, such as an Actor's kind or a
 * Hypothesis. Its words carry the meaning; color and an icon reinforce them.
 */
export function Badge({ tone = "neutral", tentative = false, icon, children }: BadgeProps) {
  return (
    <span className={badge({ tone, tentative })}>
      {icon && <Icon icon={icon} size={12} />}
      {children}
    </span>
  );
}
