import { Field } from "@base-ui/react/field";
import { CircleAlert } from "lucide-react";

import { field } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

const styles = field();

export interface TextFieldProps {
  /** Names the field, above it. */
  label: string;
  /** A hint that helps a person fill it in, beneath the label. */
  description?: string;
  /** Why the value can't be used, and how to fix it. Marks the field invalid. */
  error?: string;
  /** For a longer answer, such as a description of a Change. */
  multiline?: boolean;
  name?: string;
  /** What a single line holds. Browsers don't mark spelling in addresses. */
  type?: "text" | "url" | "email" | "search";
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}

/**
 * A labelled text field, with a hint and an error when needed. Its label, hint
 * and error are connected to it for assistive technologies.
 */
export function TextField({
  label,
  description,
  error,
  multiline = false,
  type,
  name,
  disabled,
  ...control
}: TextFieldProps) {
  return (
    <Field.Root name={name} disabled={disabled} invalid={Boolean(error)} className={styles.root}>
      <Field.Label className={styles.label}>{label}</Field.Label>
      {description && (
        <Field.Description className={styles.description}>{description}</Field.Description>
      )}
      <Field.Control
        {...control}
        type={multiline ? undefined : type}
        render={multiline ? <textarea /> : undefined}
        className={styles.input}
      />
      {error && (
        <Field.Error match className={styles.error}>
          <span className={styles.errorIcon}>
            <Icon icon={CircleAlert} />
          </span>
          {error}
        </Field.Error>
      )}
    </Field.Root>
  );
}
