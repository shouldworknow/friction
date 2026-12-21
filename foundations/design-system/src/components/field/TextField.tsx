import { Field } from "@base-ui/react/field";

import { field } from "../../../styled-system/recipes";
import { type AffixesProps, Frame, Group } from "./Frame.tsx";

const styles = field();

export interface TextFieldProps extends AffixesProps {
  /** Names the field, above it. */
  label: string;
  /** A hint that helps a person fill it in, beneath the label. */
  description?: string;
  /** Why the value can't be used, and how to fix it. Marks the field invalid. */
  error?: string;
  /** For a longer answer, such as a description of a Change. It takes no prefix or suffix. */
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
 * and error are connected to it for assistive technologies. Words inside its
 * edge, such as a unit, are heard with its hint.
 */
export function TextField({
  label,
  description,
  error,
  name,
  disabled,
  multiline = false,
  type,
  prefix,
  suffix,
  ...control
}: TextFieldProps) {
  const affixed = !multiline && (prefix !== undefined || suffix !== undefined);
  return (
    <Frame label={label} description={description} error={error} name={name} disabled={disabled}>
      {affixed ? (
        <Group prefix={prefix} suffix={suffix} invalid={Boolean(error)} disabled={disabled}>
          <Field.Control {...control} type={type} className={styles.groupInput} />
        </Group>
      ) : (
        <Field.Control
          {...control}
          type={multiline ? undefined : type}
          render={multiline ? <textarea /> : undefined}
          className={styles.input}
        />
      )}
    </Frame>
  );
}
