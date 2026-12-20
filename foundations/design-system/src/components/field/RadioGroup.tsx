import { Field } from "@base-ui/react/field";
import { Fieldset } from "@base-ui/react/fieldset";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";

import { choice } from "../../../styled-system/recipes";

const styles = choice({ kind: "radio" });

export interface RadioOption {
  value: string;
  label: string;
  /** More about the option, beneath its label. */
  description?: string;
}

export interface RadioGroupProps {
  /** Names the choice, above the options. */
  label: string;
  options: RadioOption[];
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
}

/**
 * One choice among a few options, all visible at once. Arrow keys move
 * between the options.
 */
export function RadioGroup({ label, options, name, disabled, ...state }: RadioGroupProps) {
  return (
    <Field.Root name={name} disabled={disabled}>
      <Fieldset.Root render={<BaseRadioGroup<string> {...state} />} className={styles.group}>
        <Fieldset.Legend className={styles.legend}>{label}</Fieldset.Legend>
        {options.map((option) => (
          <Field.Item key={option.value} className={styles.item}>
            <Field.Label className={styles.label}>
              <Radio.Root value={option.value} className={styles.control}>
                <Radio.Indicator className={styles.indicator}>
                  {/* Drawn in the text color, which forced colors keep, unlike a fill. */}
                  <svg aria-hidden="true" viewBox="0 0 8 8" width="8" height="8">
                    <circle cx="4" cy="4" r="4" fill="currentColor" />
                  </svg>
                </Radio.Indicator>
              </Radio.Root>
              <span className={styles.labelText}>{option.label}</span>
            </Field.Label>
            {option.description && (
              <Field.Description className={styles.hint}>{option.description}</Field.Description>
            )}
          </Field.Item>
        ))}
      </Fieldset.Root>
    </Field.Root>
  );
}
