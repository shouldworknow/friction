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
  error?: string | undefined;
  /** For a longer answer, such as a description of a change. It takes no prefix or suffix. */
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
 * A labelled text field, with a hint and an error when needed, such as the
 * address where the actors reach a system.
 *
 * ## When to use
 *
 * - Text a person types on a single line, such as a name or an address.
 *   Give an address its `type`, so browsers don't mark its spelling.
 * - A longer answer, such as a description of a change, on several lines
 *   that can grow.
 * - Words inside its edge, such as a scheme before an address or a unit
 *   after a value. A multiline field takes none.
 *
 * When the value can't be used, say why in its error, and how to fix it.
 *
 * ## Avoid
 *
 * - A number, such as a timeout: use a `NumberField`.
 * - A secret, such as an API key: use a `SecretField`.
 * - Choosing one of a known list of options: use a `Select`, or a
 *   `Combobox` for a list long enough to search.
 *
 * ## Accessibility
 *
 * - Its label names it. Its hint and error describe it, and words inside its
 *   edge are heard with its hint.
 * - Focus thickens its edge in slate, inside the field, so nothing around it
 *   moves. Forced colors restore the system's outline.
 * - An invalid field is announced as invalid. Its error is in words beside an
 *   icon, not in its red edge alone.
 * - A click on the words inside its edge focuses the field.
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
