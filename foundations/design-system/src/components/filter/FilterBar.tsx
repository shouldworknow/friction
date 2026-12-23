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
  useState,
} from "react";

import { filterBar } from "../../../styled-system/recipes";
import { Button } from "../button/Button.tsx";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";
import { Menu } from "../menu/Menu.tsx";
import { useComponentShortcut } from "../shortcut/ShortcutProvider.tsx";
import { Tooltip } from "../tooltip/Tooltip.tsx";

const styles = filterBar();

// Opens the menu that adds a filter, as in many tools that filter a list.
const addKeys = "/";

// Where focus goes once the filter it was on is gone.
const AddButton = createContext<RefObject<HTMLButtonElement | null> | null>(null);

// A field's name within a sentence, such as "strength" in "Remove strength
// filter": in lower case, as Friction writes its concepts, unless it's an
// acronym, such as URL.
const inSentence = (name: string) =>
  /^\p{Lu}\p{Ll}/u.test(name) ? name[0]!.toLocaleLowerCase() + name.slice(1) : name;

export interface FilterBarRootProps {
  /** Names the filters for assistive technologies, such as "Filter findings". */
  label: string;
  /**
   * What a filter can be added for, in the menu that adds one: a
   * `Menu.Group` of checkbox items for each field, such as strength.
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
  /** Its field's icon, as in the menu that adds it, so filters tell apart at a glance. */
  icon?: LucideIcon | undefined;
  /** The values it keeps, such as "Strong or Moderate". */
  value: string;
  onRemove: () => void;
  /** Changes its values: menu items, such as a checkbox item for each value. */
  children?: ReactNode;
}

/**
 * Filters that narrow a list, such as findings by strength, each showing
 * what it keeps. Filter comes first and adds one from a menu. Each filter is
 * a quiet chip: pressing it changes its values, and its cross removes it.
 * Give it a `Filter` for each filter that applies.
 *
 * ## When to use
 *
 * - Narrowing a list by the values of its fields, such as findings by
 *   strength or run, with a filter for each field.
 * - Showing what each filter keeps, such as "Strength Strong or Moderate",
 *   and changing its values from the filter itself.
 * - Telling filters apart at a glance: give each field an icon, the same on
 *   its `Menu.Group` in the menu that adds it and on its filter.
 * - Clearing every filter at once, while any applies.
 *
 * ## Avoid
 *
 * - A single choice about a view, such as whether to show interrupted runs
 *   or how to sort a list: use a `Menu`.
 *
 * ## Accessibility
 *
 * - The filters are a group, named by its label, such as "Filter findings".
 *   Each filter is a group named after its field, such as "Strength filter".
 * - A filter's values open a menu that changes them. Its remove button is
 *   named after it, such as "Remove strength filter", and shows that name in
 *   a tooltip.
 * - Once the filter focus was on is gone, whether removed, cleared or emptied
 *   from its own menu, focus moves to the menu that adds filters, so a person
 *   doesn't lose their place.
 * - The list it narrows changes out of sight of a screen reader. Announce how
 *   many items remain once a filter changes, with `useAnnounce`, such as "3
 *   findings", or that none do.
 */
function Root({ label, menu, onClear, children }: FilterBarRootProps) {
  const add = useRef<HTMLButtonElement>(null);
  const [adding, setAdding] = useState(false);
  const works = useComponentShortcut(addKeys, () => setAdding(true), { label });
  return (
    <div role="group" aria-label={label} className={styles.root}>
      {/* First, so it stays put as filters come and go. */}
      <Menu.Root open={adding} onOpenChange={setAdding}>
        <Menu.Trigger
          ref={add}
          size="small"
          icon={ListFilter}
          shortcut={works ? addKeys : undefined}
        >
          Filter
        </Menu.Trigger>
        <Menu.Popup>{menu}</Menu.Popup>
      </Menu.Root>
      <AddButton.Provider value={add}>{children}</AddButton.Provider>
      {onClear && (
        <Button
          size="small"
          tone="plain"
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

function Filter({ field, icon, value, onRemove, children }: FilterBarFilterProps) {
  const add = useContext(AddButton);
  const focus = useFocusWhenGone();
  // One element, so focus underlines the field and values as one.
  const label = (
    <>
      {icon && (
        <span className={styles.icon}>
          <Icon icon={icon} />
        </span>
      )}
      <span>
        <span className={styles.field}>{field}</span> {value}
      </span>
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
      <Tooltip label={`Remove ${inSentence(field)} filter`}>
        <BaseButton
          aria-label={`Remove ${inSentence(field)} filter`}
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

/** Filters that narrow a list, such as findings by strength. `Root` says how to use it. */
export const FilterBar = { Root, Filter };
