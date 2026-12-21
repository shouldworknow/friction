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
 * unit inside its edge. The arrow keys step it, and it says numbers the way
 * the rest of Friction does.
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
