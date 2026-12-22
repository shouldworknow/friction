import { badge } from "../../../styled-system/recipes";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";

type BadgeTone =
  | {
      /** What the color means. The label says the same in words. */
      tone?: "neutral" | "success" | "warning" | "error" | "interpretation";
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
  /** Drops the tint, for dense views such as a table, where tints pile up. */
  plain?: boolean;
  children: string;
};

/**
 * A short label that classifies something, such as an Actor's kind or a
 * Hypothesis. Its words carry the meaning; color and an icon reinforce them.
 *
 * ## When to use
 *
 * - **Neutral**, the default, to classify without drawing attention, such as
 *   an Actor's kind.
 * - **Success**, **warning** and **error**, the tones notices and toasts use,
 *   for an outcome, such as a check that passed or failed.
 * - **Interpretation** for Friction's own classification, such as a
 *   Hypothesis, in the accent.
 * - **Tentative** for something not yet settled, such as a Hypothesis, with a
 *   dashed edge.
 * - **Better** and **worse** for a change, such as an Improvement or a
 *   Regression, always with an icon whose shape says which way. A change
 *   isn't an outcome, so these have colors of their own.
 * - **An icon** where a shape helps tell kinds apart, such as a person from
 *   an AI agent.
 * - **Plain**, without its tint, in dense views such as a table, where tints
 *   pile up.
 *
 * ## Avoid
 *
 * - Saying where something is in its course, such as a Run under way: use
 *   `Status`.
 * - More than a word or two: a badge stays on one line.
 *
 * ## Accessibility
 *
 * - Its words carry the meaning, and assistive technologies read them as
 *   text. Its icon is hidden from them.
 * - Color never says it alone: a change for better or worse always has an
 *   icon whose shape says which way.
 * - Color never says it alone: a badge with a tone says it in words too.
 * - Forced colors set its words and edge in the system's text color.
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
