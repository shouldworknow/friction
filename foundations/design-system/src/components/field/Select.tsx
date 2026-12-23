import { Field } from "@base-ui/react/field";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronsUpDown, CircleAlert } from "lucide-react";

import { field, menu, select } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";
import { ScrollArea } from "../scroll/ScrollArea.tsx";

const styles = field();
const trigger = select();
const options = menu();

export interface SelectOption<Value extends string> {
  value: Value;
  /** What the option reads as, in the list and once chosen. */
  label: string;
}

export interface SelectProps<Value extends string> {
  /** Names the field, above it. */
  label: string;
  /** A hint that helps a person choose, beneath the label. */
  description?: string;
  /** Why the choice can't be used, and how to fix it. Marks the field invalid. */
  error?: string;
  options: readonly SelectOption<Value>[];
  /** Shown until a person chooses, such as "Choose a scenario". */
  placeholder?: string;
  name?: string;
  value?: Value | null;
  defaultValue?: Value | null;
  onValueChange?: (value: Value | null) => void;
  required?: boolean;
  disabled?: boolean;
}

/**
 * A labelled choice of one option from a list too long for radio buttons,
 * such as a scenario. It looks like a text field, so a form reads as one.
 * Its options open beneath it: a long one wraps, and many scroll within the
 * room there is.
 *
 * ## When to use
 *
 * - Choosing one of several options, such as the scenario an investigation
 *   repeats, where showing them all at once would take too much room.
 *
 * Give it a placeholder, such as "Choose a scenario", until a person
 * chooses. When the choice can't be used, say why in its error, and how to
 * fix it.
 *
 * ## Avoid
 *
 * - A few options a person should see at once: use a `RadioGroup`.
 * - A list long enough to search: use a `Combobox`.
 * - Actions, or choices about a view, such as how to sort a list: use a
 *   `Menu`.
 *
 * ## Accessibility
 *
 * - Its label names it, and its hint and error describe it. An invalid select
 *   is announced as invalid.
 * - The arrow keys open its options and move through them, and Enter chooses
 *   one. Focus then returns to the field, which reads as the option chosen.
 * - Focus thickens its edge, as on a text field. Forced colors restore the
 *   system's outline.
 * - The chosen option is checked.
 * - One that isn't available can't be focused or opened.
 */
export function Select<Value extends string>({
  label,
  description,
  error,
  options: choices,
  placeholder,
  name,
  disabled,
  ...control
}: SelectProps<Value>) {
  return (
    <Field.Root name={name} disabled={disabled} invalid={Boolean(error)} className={styles.root}>
      <BaseSelect.Root items={choices} disabled={disabled} {...control}>
        <BaseSelect.Label className={styles.label}>{label}</BaseSelect.Label>
        {description && (
          <Field.Description className={styles.description}>{description}</Field.Description>
        )}
        <BaseSelect.Trigger className={`${styles.input} ${trigger.trigger}`}>
          <BaseSelect.Value placeholder={placeholder} className={trigger.value} />
          <BaseSelect.Icon className={trigger.icon}>
            <Icon icon={ChevronsUpDown} />
          </BaseSelect.Icon>
        </BaseSelect.Trigger>
        <Options choices={choices} />
      </BaseSelect.Root>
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

// The options, in a popup beneath the field that scrolls when they're many.
function Options<Value extends string>({ choices }: { choices: readonly SelectOption<Value>[] }) {
  return (
    <BaseSelect.Portal>
      <BaseSelect.Positioner
        align="start"
        sideOffset={4}
        alignItemWithTrigger={false}
        className={options.positioner}
      >
        <BaseSelect.Popup className={options.popup}>
          <ScrollArea list>
            <BaseSelect.List className={options.content}>
              {choices.map((option) => (
                <BaseSelect.Item key={option.value} value={option.value} className={options.item}>
                  <span className={options.glyph}>
                    <BaseSelect.ItemIndicator>
                      <Icon icon={Check} />
                    </BaseSelect.ItemIndicator>
                  </span>
                  <BaseSelect.ItemText className={options.label}>
                    {option.label}
                  </BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </ScrollArea>
        </BaseSelect.Popup>
      </BaseSelect.Positioner>
    </BaseSelect.Portal>
  );
}
