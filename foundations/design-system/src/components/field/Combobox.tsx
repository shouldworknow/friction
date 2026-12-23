import { Combobox as BaseCombobox } from "@base-ui/react/combobox";
import { Check, ChevronsUpDown } from "lucide-react";
import { type RefObject, useMemo, useRef } from "react";

import { field, menu, select } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";
import { Frame } from "./Frame.tsx";
import type { Option } from "../option.ts";
import { ScrollArea } from "../scroll/ScrollArea.tsx";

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
  options: readonly Option<Value>[];
  /** Shown until a person types, such as "Search scenarios". */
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
      <BaseCombobox.Positioner
        anchor={anchor}
        align="start"
        sideOffset={4}
        className={options.positioner}
      >
        <BaseCombobox.Popup className={options.popup}>
          <ScrollArea list>
            <div className={options.content}>
              <BaseCombobox.Empty className={parts.empty}>No matches</BaseCombobox.Empty>
              <BaseCombobox.List>
                {(option: Option) => (
                  <BaseCombobox.Item
                    key={option.value}
                    value={option.value}
                    disabled={option.disabled}
                    className={options.item}
                  >
                    <span className={options.glyph}>
                      <BaseCombobox.ItemIndicator>
                        <Icon icon={Check} />
                      </BaseCombobox.ItemIndicator>
                    </span>
                    <span className={options.label}>{option.label}</span>
                  </BaseCombobox.Item>
                )}
              </BaseCombobox.List>
            </div>
          </ScrollArea>
        </BaseCombobox.Popup>
      </BaseCombobox.Positioner>
    </BaseCombobox.Portal>
  );
}

/**
 * A labelled choice of one option from a list long enough to search, such as
 * a workspace's scenarios. Typing narrows the options, and the field then
 * reads as the option chosen.
 *
 * ## When to use
 *
 * - Choosing one of many options, where finding one by name is quicker than
 *   looking through them all.
 * - Browsing every option from its button, when a person doesn't know what
 *   to type.
 *
 * ## Avoid
 *
 * - A short list: use a `Select`.
 * - A few options a person should see at once: use a `RadioGroup`.
 *
 * ## Accessibility
 *
 * - Its label names it, and its hint and error describe it. An invalid field
 *   is announced as invalid.
 * - Typing narrows the options and readies the first match, the arrow keys
 *   move through them, and Enter chooses one.
 * - When nothing matches it says so, and assistive technologies hear it.
 * - Its button, for the pointer, is named after the field and left out of
 *   the tab order.
 * - Focus thickens its edge, as on a text field.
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
        <BaseCombobox.InputGroup ref={group} className={styles.group}>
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
