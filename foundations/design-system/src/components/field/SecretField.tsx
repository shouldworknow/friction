import { Field } from "@base-ui/react/field";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { field } from "../../../styled-system/recipes";
import { Button } from "../button/Button.tsx";
import { CopyButton } from "../copy/CopyButton.tsx";
import { Frame, Group } from "./Frame.tsx";

const styles = field();

export interface SecretFieldProps {
  /** Names the secret, above it, such as "API key". */
  label: string;
  /** Names its button to show the secret, such as "Show API key". */
  showLabel: string;
  /** A hint, such as where to find the secret, beneath the label. */
  description?: string;
  /** Why the value can't be used, and how to fix it. Marks the field invalid. */
  error?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  /** For a secret Friction made, such as a token, which a person copies rather than types. */
  readOnly?: boolean;
  /** Offers to copy it, named such as "Copy token". */
  copyLabel?: string;
}

/**
 * A secret, such as an API key, hidden until a person asks to see it. It asks
 * browsers not to correct it, and password managers not to save it as a
 * password, though not every one listens.
 *
 * ## When to use
 *
 * - A secret a person types, such as the API key Friction uses to start runs.
 * - A secret Friction made, such as a token, which a person copies rather
 *   than types: make it read-only and offer to copy it.
 *
 * Its buttons to show and copy the secret sit inside its edge, after it.
 *
 * ## Avoid
 *
 * - Text that isn't secret: use a `TextField`.
 *
 * ## Accessibility
 *
 * - Its label names it, and its hint and error describe it.
 * - Its button to show the secret is named by its show label, such as
 *   "Show API key", and is announced as pressed while the secret shows.
 * - Its copy button is named by its copy label, such as "Copy token", and
 *   assistive technologies hear whether the copy worked.
 * - A field that isn't available can't be shown or copied either. Its
 *   buttons go with it: Tab passes them, and assistive technologies, which
 *   announce the field as unavailable, leave them out.
 */
export function SecretField({
  label,
  showLabel,
  description,
  error,
  name,
  disabled,
  value,
  defaultValue = "",
  onValueChange,
  copyLabel,
  ...control
}: SecretFieldProps) {
  const [shown, setShown] = useState(false);
  const [typed, setTyped] = useState(defaultValue);
  const secret = value ?? typed;
  return (
    <Frame label={label} description={description} error={error} name={name} disabled={disabled}>
      <Group
        invalid={Boolean(error)}
        disabled={disabled}
        actions={
          <>
            <Button
              size="small"
              icon={shown ? EyeOff : Eye}
              label={showLabel}
              aria-pressed={shown}
              disabled={disabled}
              onClick={() => setShown(!shown)}
            />
            {copyLabel && (
              <CopyButton text={secret} label={copyLabel} disabled={disabled === true} />
            )}
          </>
        }
      >
        <Field.Control
          {...control}
          value={secret}
          onValueChange={(next) => {
            setTyped(next);
            onValueChange?.(next);
          }}
          type={shown ? "text" : "password"}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          // Password managers' own ways to leave a field alone: 1Password,
          // LastPass, Bitwarden and Dashlane.
          data-1p-ignore=""
          data-lpignore="true"
          data-bwignore=""
          data-form-type="other"
          className={styles.groupInput}
        />
      </Group>
    </Frame>
  );
}
