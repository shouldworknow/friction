import { Combobox as BaseCombobox } from "@base-ui/react/combobox";
import { Check, ChevronsUpDown } from "lucide-react";
import { type RefObject, useMemo, useRef } from "react";

import { field, menu, select } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";
import { Frame } from "./Frame.tsx";
import type { SelectOption } from "./Select.tsx";

const styles = field();
const parts = select();
const options = menu();

export interface ComboboxProps<Value extends string> {
  /** Names the field, above it, such as "System". */
  label: string;
  /** A hint that helps a person choose, beneath the label. */
  description?: string;
  /** Why the choice can't be used, and how to fix it. Marks the field invalid. */
  error?: string;
  options: readonly SelectOption<Value>[];
  /** Shown until a person types, such as "Search Scenarios". */
  placeholder?: string;
  name?: string;
  value?: Value | null;
  defaultValue?: Value | null;
  onValueChange?: (value: Value | null) => void;
  required?: boolean;
  disabled?: boolean;
}

// The options that match what a person typed, or why there are none, lined
// up with the field's edge.
function Options({ anchor }: { anchor: RefObject<HTMLDivElement | null> }) {
  return (
    <BaseCombobox.Portal>
      <BaseCombobox.Positioner anchor={anchor} align="start" sideOffset={4}>
        <BaseCombobox.Popup className={options.popup}>
          <BaseCombobox.Empty className={parts.empty}>No matches</BaseCombobox.Empty>
          <BaseCombobox.List>
            {(option: SelectOption<string>) => (
              <BaseCombobox.Item key={option.value} value={option.value} className={options.item}>
                <span className={options.glyph}>
                  <BaseCombobox.ItemIndicator>
                    <Icon icon={Check} />
                  </BaseCombobox.ItemIndicator>
                </span>
                <span className={options.label}>{option.label}</span>
              </BaseCombobox.Item>
            )}
          </BaseCombobox.List>
        </BaseCombobox.Popup>
      </BaseCombobox.Positioner>
    </BaseCombobox.Portal>
  );
}

const attribute = (on: boolean | undefined) => (on ? "" : undefined);

/**
 * A labelled choice of one option from a list long enough to search, such as
 * a workspace's Scenarios. Typing narrows the options; the arrow keys move
 * through them and Enter chooses one. A short list is a select.
 */
export function Combobox<Value extends string>({
  label,
  description,
  error,
  options: choices,
  placeholder,
  name,
  disabled,
  onValueChange,
  ...control
}: ComboboxProps<Value>) {
  const group = useRef<HTMLDivElement>(null);
  const items = useMemo(
    () =>
      BaseCombobox.createItems(choices, {
        getValue: (option) => option.value,
        getLabel: (option) => option.label,
      }),
    [choices],
  );
  return (
    <Frame label={label} description={description} error={error} name={name} disabled={disabled}>
      <BaseCombobox.Root
        {...control}
        items={items}
        disabled={disabled}
        autoHighlight
        onValueChange={(value) => onValueChange?.(value)}
      >
        <BaseCombobox.InputGroup
          ref={group}
          className={styles.group}
          data-invalid={attribute(Boolean(error))}
          data-disabled={attribute(disabled)}
        >
          <BaseCombobox.Input placeholder={placeholder} className={styles.groupInput} />
          {/* For the pointer: Base UI names it after the field and leaves it out of the tab order. */}
          <BaseCombobox.Trigger className={parts.toggle}>
            <Icon icon={ChevronsUpDown} />
          </BaseCombobox.Trigger>
        </BaseCombobox.InputGroup>
        <Options anchor={group} />
      </BaseCombobox.Root>
    </Frame>
  );
}
