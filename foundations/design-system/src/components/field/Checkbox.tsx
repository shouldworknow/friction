import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { Field } from "@base-ui/react/field";
import { Check } from "lucide-react";

import { choice } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

const styles = choice({ kind: "checkbox" });

export interface CheckboxProps {
  /** What checking it means, beside it. */
  label: string;
  /** More about the choice, beneath the label. */
  description?: string;
  name?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
}

/**
 * A choice a person turns on or off, with its label beside it, such as
 * repeating only the Runs with a Finding.
 *
 * ## When to use
 *
 * - A choice that takes effect once its form is submitted.
 * - Several related choices, each on its own line, any of which can be on.
 * - A hint beneath the label, where the choice needs more explanation.
 *
 * ## Avoid
 *
 * - A setting that takes effect as soon as it's turned on or off: use a
 *   `Switch`.
 * - One choice among a few options: use a `RadioGroup`.
 *
 * ## Accessibility
 *
 * - Clicking it or its label, or pressing Space, checks it. The space beside
 *   the label doesn't respond.
 * - Its label names it, and its hint describes it.
 * - Focus underlines its label, as on other controls, and forced colors
 *   outline it too.
 * - One that isn't available is announced as unavailable, and fades.
 */
export function Checkbox({ label, description, name, disabled, ...state }: CheckboxProps) {
  return (
    <Field.Root name={name} disabled={disabled} className={styles.item}>
      <Field.Label className={styles.label}>
        <BaseCheckbox.Root {...state} className={styles.control}>
          <BaseCheckbox.Indicator className={styles.indicator}>
            <Icon icon={Check} size={12} />
          </BaseCheckbox.Indicator>
        </BaseCheckbox.Root>
        <span className={styles.labelText}>{label}</span>
      </Field.Label>
      {description && <Field.Description className={styles.hint}>{description}</Field.Description>}
    </Field.Root>
  );
}
