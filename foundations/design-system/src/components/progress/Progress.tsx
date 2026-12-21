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
   * How much is done, in words, such as "3 of 8 finished", shown beside the
   * label and announced. Without it, a percentage.
   */
  valueText?: string;
}

/**
 * How much of a task is done, such as the Runs of an Investigation that have
 * finished. While that isn't known yet, the bar pulses gently. It says how
 * much in words, beside its label.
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
          {(formatted) => (value === null ? null : (valueText ?? formatted))}
        </BaseProgress.Value>
      </div>
      <BaseProgress.Track className={styles.track}>
        <BaseProgress.Indicator className={styles.indicator} />
      </BaseProgress.Track>
    </BaseProgress.Root>
  );
}
