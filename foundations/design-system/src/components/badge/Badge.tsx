import { badge } from "../../../styled-system/recipes";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";

type BadgeTone =
  | {
      /** What the color means. The label says the same in words. */
      tone?: "neutral" | "interpretation";
      /** A shape that tells kinds apart without relying on color. */
      icon?: LucideIcon;
    }
  | {
      /** A change for better or worse, such as an Improvement or a Regression. */
      tone: "better" | "worse";
      /** The shape that says which way, so the color never says it alone. */
      icon: LucideIcon;
    };

export type BadgeProps = BadgeTone & {
  /** Marks something not yet settled, such as a Hypothesis, with a dashed edge. */
  tentative?: boolean;
  /** Drops the frame, for dense views such as a table, where frames pile up. */
  plain?: boolean;
  children: string;
};

/**
 * A short label that classifies something, such as an Actor's kind or a
 * Hypothesis. Its words carry the meaning; color and an icon reinforce them.
 */
export function Badge({
  tone = "neutral",
  tentative = false,
  plain = false,
  icon,
  children,
}: BadgeProps) {
  return (
    <span className={badge({ tone, tentative, plain })}>
      {icon && <Icon icon={icon} size={12} />}
      {children}
    </span>
  );
}
