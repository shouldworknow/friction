import { badge } from "../../../styled-system/recipes";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";
import type { NoticeTone } from "../notice/tones.ts";

type BadgeTone =
  | {
      /** What the color means. The label says the same in words. */
      tone?: NoticeTone | "interpretation";
      /** A shape that tells kinds apart without relying on color. */
      icon?: LucideIcon;
    }
  | {
      /** A change for better or worse, such as an improvement or a regression. */
      tone: "better" | "worse";
      /** The shape that says which way, so the color never says it alone. */
      icon: LucideIcon;
    };

export type BadgeProps = BadgeTone & {
  /** Marks something not yet settled, such as a hypothesis, with a dashed edge. */
  tentative?: boolean;
  /** Drops the tint, for dense views such as a table, where tints pile up. */
  plain?: boolean;
  children: string;
};

/**
 * A short label that classifies something, such as an actor's kind or a
 * hypothesis. Its words carry the meaning; color and an icon reinforce them.
 *
 * ## When to use
 *
 * - **Neutral**, the default, to classify without drawing attention, such as
 *   an actor's kind.
 * - **Success**, **warning** and **error**, the tones notices and toasts use,
 *   for an outcome, such as a check that passed or failed.
 * - **Interpretation** for what Friction itself classifies, such as a
 *   finding it confirmed, in the accent.
 * - **Tentative**, with a dashed edge, for what isn't settled yet, such as
 *   Friction's hypothesis, alongside its interpretation tone.
 * - **Better** and **worse** for a change, such as an improvement or a
 *   regression, always with an icon whose shape says which way. A change
 *   isn't an outcome, so these have colors of their own.
 * - **An icon** where a shape helps tell kinds apart, such as a person from
 *   an AI agent.
 * - A count, only where another component sets it beside its label, as `Tabs`
 *   does.
 * - **Plain**, without its tint, in dense views such as a table, where tints
 *   pile up.
 *
 * ## Avoid
 *
 * - Saying where something is in its course, such as a run under way: use
 *   `Status`.
 * - More than a word or two: a badge stays on one line.
 *
 * ## Accessibility
 *
 * - Its words carry the meaning, and assistive technologies read them as
 *   text. Its icon is hidden from them.
 * - Color never says it alone: a badge with a tone says it in words too,
 *   and a change for better or worse always has an icon whose shape says
 *   which way.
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
