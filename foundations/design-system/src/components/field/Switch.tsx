import { Field } from "@base-ui/react/field";
import { Switch as BaseSwitch } from "@base-ui/react/switch";

import { choice } from "../../../styled-system/recipes";

const styles = choice({ kind: "switch" });

export interface SwitchProps {
  /** What turning it on does, beside it, such as "Record screenshots". */
  label: string;
  /** More about the setting, beneath the label. */
  description?: string;
  name?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
}

/**
 * A setting that takes effect as soon as a person turns it on or off, such as
 * recording screenshots during runs, with its label beside it.
 *
 * ## When to use
 *
 * - A setting that applies at once, without saving a form.
 * - A hint beneath the label, such as what turning it on costs.
 *
 * ## Avoid
 *
 * - A choice that waits for a form to be submitted: use a `Checkbox`.
 * - One choice among a few options: use a `RadioGroup`.
 *
 * ## Accessibility
 *
 * - A switch, announced as on or off. Clicking it or its label, or pressing
 *   Space, turns it on or off.
 * - Its label names it, and its hint describes it.
 * - Focus underlines its label, as on other controls, and forced colors
 *   outline it too. Its thumb is edged, so it shows with forced colors.
 * - One that isn't available is announced as unavailable, and fades.
 */
export function Switch({ label, description, name, disabled, ...state }: SwitchProps) {
  return (
    <Field.Root name={name} disabled={disabled} className={styles.item}>
      <Field.Label className={styles.label}>
        <BaseSwitch.Root {...state} className={styles.control}>
          <BaseSwitch.Thumb className={styles.thumb} />
        </BaseSwitch.Root>
        <span className={styles.labelText}>{label}</span>
      </Field.Label>
      {description && <Field.Description className={styles.hint}>{description}</Field.Description>}
    </Field.Root>
  );
}
