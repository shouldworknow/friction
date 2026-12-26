import { FilterBar, Menu } from "@friction/design-system";
import { CircleAlert } from "lucide-react";

interface OnlyFailedProps {
  on: boolean;
  onChange: (on: boolean) => void;
}

/** Narrows a timeline to the calls that failed. */
export function OnlyFailed({ on, onChange }: OnlyFailedProps) {
  const failed = (
    <Menu.CheckboxItem checked={on} onCheckedChange={onChange}>
      Failed
    </Menu.CheckboxItem>
  );
  return (
    <FilterBar.Root
      label="Filter records"
      menu={
        <Menu.Group label="Calls" icon={CircleAlert}>
          {failed}
        </Menu.Group>
      }
      onClear={on ? () => onChange(false) : undefined}
    >
      {on && (
        <FilterBar.Filter
          field="Calls"
          icon={CircleAlert}
          value="Failed"
          onRemove={() => onChange(false)}
        >
          {failed}
        </FilterBar.Filter>
      )}
    </FilterBar.Root>
  );
}
