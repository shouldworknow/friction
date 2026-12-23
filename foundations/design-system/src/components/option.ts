/** One of a set of choices, such as in a select, a combobox, a radio group or a menu. */
export interface Option<Value extends string = string> {
  value: Value;
  /** What it reads as, among the others and once chosen. */
  label: string;
  /** Shown, but can't be chosen, such as a view that isn't available yet. */
  disabled?: boolean;
}
