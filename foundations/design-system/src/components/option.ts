/** One of a set of choices, such as in a select, a combobox, a radio group or a menu. */
export interface Option<Value extends string = string> {
  value: Value;
  /** What it reads as, among the others and once chosen. */
  label: string;
  /** Shown, but can't be chosen, such as a view that isn't available yet. */
  disabled?: boolean;
}

/** What a field that chooses one of its options takes, such as a select or a combobox. */
export interface OptionFieldProps<Value extends string> {
  /** Names the field, above it, such as "System". */
  label: string;
  /** A hint that helps a person choose, beneath the label. */
  description?: string;
  /** Why the choice can't be used, and how to fix it. Marks the field invalid. */
  error?: string;
  options: readonly Option<Value>[];
  /** Shown until a person chooses, such as "Choose a scenario". */
  placeholder?: string;
  name?: string;
  value?: Value | null;
  defaultValue?: Value | null;
  onValueChange?: (value: Value | null) => void;
  required?: boolean;
  disabled?: boolean;
}
