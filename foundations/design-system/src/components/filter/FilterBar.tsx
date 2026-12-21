import { Button as BaseButton } from "@base-ui/react/button";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { ChevronDown, ListFilter, X } from "lucide-react";
import {
  type ReactNode,
  type RefObject,
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";

import { filterBar } from "../../../styled-system/recipes";
import { Button } from "../button/Button.tsx";
import { Icon } from "../icon/Icon.tsx";
import { Menu } from "../menu/Menu.tsx";
import { Tooltip } from "../tooltip/Tooltip.tsx";

const styles = filterBar();

// Where focus goes once the filter it was on is gone.
const AddButton = createContext<RefObject<HTMLButtonElement | null> | null>(null);

export interface FilterBarRootProps {
  /** Names the filters for assistive technologies, such as "Filter Findings". */
  label: string;
  /**
   * What a filter can be added for, in the menu that adds one: a
   * `Menu.Group` of checkbox items for each field, such as Strength.
   */
  menu: ReactNode;
  /** Removes every filter. Pass it while any applies, which shows a button that does. */
  onClear?: (() => void) | undefined;
  /** The filters that apply, as `FilterBar.Filter`s. */
  children?: ReactNode;
}

export interface FilterBarFilterProps {
  /** What it filters by, such as "Strength". */
  field: string;
  /** The values it keeps, such as "Strong or Moderate". */
  value: string;
  onRemove: () => void;
  /** Changes its values: menu items, such as a checkbox item for each value. */
  children?: ReactNode;
}

function Root({ label, menu, onClear, children }: FilterBarRootProps) {
  const add = useRef<HTMLButtonElement>(null);
  return (
    <div role="group" aria-label={label} className={styles.root}>
      <AddButton.Provider value={add}>{children}</AddButton.Provider>
      <Menu.Root>
        <Menu.Trigger ref={add} size="small" icon={ListFilter}>
          Filter
        </Menu.Trigger>
        <Menu.Popup>{menu}</Menu.Popup>
      </Menu.Root>
      {onClear && (
        <Button
          size="small"
          onClick={() => {
            onClear();
            add.current?.focus();
          }}
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}

// Moves focus to the menu that adds filters when the filter it was on goes,
// however it goes: removed, cleared, or emptied from its own menu.
function useFocusWhenGone() {
  const add = useContext(AddButton);
  // Focus events reach here from the filter's menu too, through its portal.
  const within = useRef(false);
  useLayoutEffect(
    () => () => {
      if (within.current) add?.current?.focus();
    },
    [add],
  );
  return {
    onFocus: () => {
      within.current = true;
    },
    onBlur: () => {
      within.current = false;
    },
  };
}

function Filter({ field, value, onRemove, children }: FilterBarFilterProps) {
  const add = useContext(AddButton);
  const focus = useFocusWhenGone();
  const label = (
    <>
      <span className={styles.field}>{field}</span> {value}
    </>
  );
  return (
    <div role="group" aria-label={`${field} filter`} {...focus} className={styles.filter}>
      {children === undefined ? (
        <span className={styles.value}>{label}</span>
      ) : (
        <Menu.Root>
          <BaseMenu.Trigger className={styles.value}>
            {label}
            <Icon icon={ChevronDown} size={12} />
          </BaseMenu.Trigger>
          <Menu.Popup>{children}</Menu.Popup>
        </Menu.Root>
      )}
      <Tooltip label={`Remove ${field} filter`}>
        <BaseButton
          aria-label={`Remove ${field} filter`}
          onClick={() => {
            onRemove();
            add?.current?.focus();
          }}
          className={styles.remove}
        >
          <Icon icon={X} size={12} />
        </BaseButton>
      </Tooltip>
    </div>
  );
}

/**
 * Filters that narrow a list, such as Findings by Strength, each showing
 * what it keeps. A filter's values can change, it can be removed, and a menu
 * adds more. Focus moves to that menu's button once the filter it was on is
 * gone.
 */
export const FilterBar = { Root, Filter };
