import { Field } from "@base-ui/react/field";
import { Fieldset } from "@base-ui/react/fieldset";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";

import { choice } from "../../../styled-system/recipes";
import type { Option } from "../option.ts";

const styles = choice({ kind: "radio" });

export interface RadioOption<Value extends string = string> extends Option<Value> {
  /** More about the option, beneath its label. */
  description?: string;
}

export interface RadioGroupProps<Value extends string> {
  /** Names the choice, above the options. */
  label: string;
  options: readonly RadioOption<Value>[];
  name?: string;
  value?: Value;
  defaultValue?: Value;
  onValueChange?: (value: Value) => void;
  disabled?: boolean;
}

/**
 * One choice among a few options, all visible at once, such as which runs to
 * repeat, named above them.
 *
 * ## When to use
 *
 * - A choice among a few options, which a person sees all at once.
 * - A hint beneath an option, where it needs more explanation.
 *
 * ## Avoid
 *
 * - A list too long to show at once: use a `Select`, or a `Combobox` for one
 *   long enough to search.
 * - Choices that can each be on: use a `Checkbox` for each.
 *
 * ## Accessibility
 *
 * - A group of radio buttons, named by its label. Each option is named by its
 *   label and described by its hint.
 * - Arrow keys move between the options, choosing each in turn.
 * - Focus underlines the option's label, as on other controls, and forced
 *   colors outline it too. The chosen option's dot is drawn in the text
 *   color, which forced colors keep.
 * - A group that isn't available fades as a whole, its name and hints
 *   included, and its options can't be chosen.
 */
export function RadioGroup<Value extends string>({
  label,
  options,
  name,
  disabled,
  ...state
}: RadioGroupProps<Value>) {
  return (
    <Field.Root name={name} disabled={disabled}>
      <Fieldset.Root render={<BaseRadioGroup<Value> {...state} />} className={styles.group}>
        <Fieldset.Legend className={styles.legend}>{label}</Fieldset.Legend>
        {options.map((option) => (
          <Field.Item key={option.value} className={styles.item}>
            <Field.Label className={styles.label}>
              <Radio.Root
                value={option.value}
                disabled={option.disabled}
                className={styles.control}
              >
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
