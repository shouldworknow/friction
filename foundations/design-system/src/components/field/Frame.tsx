import { Field } from "@base-ui/react/field";
import { CircleAlert } from "lucide-react";
import { type ReactNode, type PointerEvent, useRef } from "react";

import { field } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

const styles = field();

interface FrameProps {
  label: string;
  description?: string | undefined;
  error?: string | undefined;
  name?: string | undefined;
  disabled?: boolean | undefined;
  children: ReactNode;
}

export function Frame({ label, description, error, name, disabled, children }: FrameProps) {
  return (
    <Field.Root name={name} disabled={disabled} invalid={Boolean(error)} className={styles.root}>
      <Field.Label className={styles.label}>{label}</Field.Label>
      {description && (
        <Field.Description className={styles.description}>{description}</Field.Description>
      )}
      {children}
      <FieldError error={error} />
    </Field.Root>
  );
}

/** Why a field's value can't be used, within its `Field.Root`. */
export function FieldError({ error }: { error: string | undefined }) {
  if (!error) return null;
  return (
    <Field.Error match className={styles.error}>
      <span className={styles.errorIcon}>
        <Icon icon={CircleAlert} />
      </span>
      {error}
    </Field.Error>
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
  narrow?: boolean;
  /** The input, styled with the `groupInput` slot. */
  children: ReactNode;
  actions?: ReactNode;
}

const attribute = (on: boolean | undefined) => (on ? "" : undefined);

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
      {actions && (
        <div className={styles.actions} inert={disabled}>
          {actions}
        </div>
      )}
    </div>
  );
}
