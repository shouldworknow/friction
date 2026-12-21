import { NumberField as BaseNumberField } from "@base-ui/react/number-field";

import { field } from "../../../styled-system/recipes";
import { locale } from "../figures/format.ts";
import { type AffixesProps, Frame, Group } from "./Frame.tsx";

const styles = field();

export interface NumberFieldProps extends AffixesProps {
  /** Names the field, above it, such as "Runs per Scenario". */
  label: string;
  /** A hint that helps a person fill it in, beneath the label. */
  description?: string;
  /** Why the value can't be used, and how to fix it. Marks the field invalid. */
  error?: string;
  name?: string;
  /** The number, or null while the field is empty. */
  value?: number | null;
  defaultValue?: number;
  onValueChange?: (value: number | null) => void;
  /** The smallest it can be. Values below it are raised to it when the field loses focus. */
  min?: number;
  /** The largest it can be. */
  max?: number;
  /**
   * How far the arrow keys move it, and how precise it is: whole numbers
   * unless the step is a fraction, such as 0.5. Shift moves ten steps.
   */
  step?: number;
  required?: boolean;
  disabled?: boolean;
}

/**
 * A labelled number, such as how many Runs to start or a timeout, with its
 * unit inside its edge. It says numbers the way the rest of Friction does.
 *
 * ## When to use
 *
 * - A quantity a person sets, such as a timeout, with its unit as a suffix.
 *   It's narrow enough that the unit stays near the number.
 * - Limits, which it keeps the value within once a person moves on.
 * - A fractional step, such as 0.5, for a value that takes fractions. It's as
 *   precise as its step, and whole otherwise.
 *
 * ## Avoid
 *
 * - Text that isn't a quantity, even when it's made of digits: use a
 *   `TextField`.
 *
 * ## Accessibility
 *
 * - Its label names it. Its hint and error describe it, and its unit is
 *   heard with its hint.
 * - The arrow keys step it, ten steps at a time with Shift, and Home and End
 *   go to its limits.
 * - Focus thickens its edge, as on a text field.
 * - An invalid field is announced as invalid, with its error in words.
 */
export function NumberField({
  label,
  description,
  error,
  name,
  disabled,
  prefix,
  suffix,
  onValueChange,
  step = 1,
  ...control
}: NumberFieldProps) {
  // As many decimal places as the step has, so typing can't add more.
  const decimals = String(step).split(".")[1]?.length ?? 0;
  return (
    <Frame label={label} description={description} error={error} name={name} disabled={disabled}>
      <BaseNumberField.Root
        {...control}
        disabled={disabled}
        step={step}
        smallStep={step}
        largeStep={step * 10}
        format={{ maximumFractionDigits: decimals }}
        locale={locale}
        onValueChange={(value) => onValueChange?.(value)}
      >
        <Group prefix={prefix} suffix={suffix} invalid={Boolean(error)} disabled={disabled} narrow>
          <BaseNumberField.Input className={styles.groupInput} />
        </Group>
      </BaseNumberField.Root>
    </Frame>
  );
}
