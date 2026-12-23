import { Field } from "@base-ui/react/field";
import { CircleAlert } from "lucide-react";
import { type ReactNode, type PointerEvent, useRef } from "react";

import { field } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

const styles = field();

// Each passes on its field's own props, which may be undefined.
export interface FrameProps {
  label: string;
  description?: string | undefined;
  error?: string | undefined;
  name?: string | undefined;
  disabled?: boolean | undefined;
  children: ReactNode;
}

/** A field's label, hint and error around its control, connected to it for assistive technologies. */
export function Frame({ label, description, error, name, disabled, children }: FrameProps) {
  return (
    <Field.Root name={name} disabled={disabled} invalid={Boolean(error)} className={styles.root}>
      <Field.Label className={styles.label}>{label}</Field.Label>
      {description && (
        <Field.Description className={styles.description}>{description}</Field.Description>
      )}
      {children}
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

export interface AffixesProps {
  /** Words before the value, such as "https://". */
  prefix?: string;
  /** Words after it, such as a unit: "ms". */
  suffix?: string;
}

interface GroupProps {
  prefix?: string | undefined;
  suffix?: string | undefined;
  invalid: boolean;
  disabled?: boolean | undefined;
  /** For a number, whose unit then stays near it. */
  narrow?: boolean;
  /** The input, styled with the `groupInput` slot. */
  children: ReactNode;
  /** Plain buttons after the input, inside its edge, such as a secret field's. */
  actions?: ReactNode;
}

const attribute = (on: boolean | undefined) => (on ? "" : undefined);

/**
 * An input with words or buttons inside its edge. Assistive technologies hear
 * the words as part of the field's description, and a click beside the
 * buttons focuses the input.
 */
export function Group({
  prefix,
  suffix,
  invalid,
  disabled,
  narrow = false,
  children,
  actions,
}: GroupProps) {
  const group = useRef<HTMLDivElement>(null);
  const focusInput = (event: PointerEvent) => {
    const input = group.current?.querySelector("input");
    if (!input || event.target === input) return;
    if (event.target instanceof Element && event.target.closest("button")) return;
    event.preventDefault();
    input.focus();
  };
  const affix = (words: string) => (
    <Field.Description render={<span />} data-affix="" className={styles.affix}>
      {words}
    </Field.Description>
  );
  return (
    <div
      ref={group}
      data-invalid={attribute(invalid)}
      data-disabled={attribute(disabled)}
      className={narrow ? `${styles.group} ${styles.narrow}` : styles.group}
      onPointerDown={focusInput}
    >
      {prefix && affix(prefix)}
      {children}
      {suffix && affix(suffix)}
      {/* Passed over, with the field, while it's unavailable: Tab and
          assistive technologies skip them, as the field says it's unavailable. */}
      {actions && (
        <div className={styles.actions} inert={disabled}>
          {actions}
        </div>
      )}
    </div>
  );
}
