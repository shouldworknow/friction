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
 * recording screenshots during Runs. A choice that waits for a form to be
 * submitted is a checkbox.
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
