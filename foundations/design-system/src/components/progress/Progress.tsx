import { Progress as BaseProgress } from "@base-ui/react/progress";

import { progress } from "../../../styled-system/recipes";

const styles = progress();

export interface ProgressProps {
  /** What's under way, such as "Runs". */
  label: string;
  /** How much is done, out of `max`, or null while that isn't known yet. */
  value: number | null;
  /** How much there is to do. A hundred by default, for a percentage. */
  max?: number;
  /**
   * How much is done, in words, such as "3 of 8 finished", or what's under
   * way while that isn't known, such as "Preparing", shown beside the label
   * and announced. Without it, a percentage, or nothing while it isn't known.
   */
  valueText?: string;
}

/**
 * How much of a task is done, such as the Runs of an Investigation that have
 * finished. It says how much in words, beside its label.
 *
 * ## When to use
 *
 * - **Counted**, in words of its own, such as "3 of 8 finished".
 * - **A percentage**, the default without words of its own, out of a hundred.
 * - **Not known yet**, with a null `value`, before how much there is to do is
 *   known. The bar pulses gently. Say what's under way in words, such as
 *   "Preparing", where that helps.
 *
 * ## Avoid
 *
 * - A view or a list that's loading: use `Loading` or `Skeleton`.
 * - An action a person just started, such as starting an Investigation: make
 *   its `Button` pending.
 *
 * ## Accessibility
 *
 * - A progress bar, named by its label. Assistive technologies hear how much
 *   is done in its words, or as a percentage.
 * - It pulses only while how much is done isn't known, and stays still with
 *   reduced motion.
 * - Forced colors drop its fill, so an edge shows what's done.
 */
export function Progress({ label, value, max = 100, valueText }: ProgressProps) {
  return (
    <BaseProgress.Root
      value={value}
      max={max}
      {...(valueText !== undefined && { getAriaValueText: () => valueText })}
      className={styles.root}
    >
      <div className={styles.header}>
        <BaseProgress.Label className={styles.label}>{label}</BaseProgress.Label>
        <BaseProgress.Value className={styles.value}>
          {(formatted) => valueText ?? (value === null ? null : formatted)}
        </BaseProgress.Value>
      </div>
      <BaseProgress.Track className={styles.track}>
        <BaseProgress.Indicator className={styles.indicator} />
      </BaseProgress.Track>
    </BaseProgress.Root>
  );
}
