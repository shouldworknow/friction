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

/** A choice a person turns on or off, with its label beside it. */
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
