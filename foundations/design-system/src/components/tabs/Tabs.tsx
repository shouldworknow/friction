import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { type ComponentProps, createContext, useContext } from "react";

import { type TabsVariant, tabs } from "../../../styled-system/recipes";
import type { Contract } from "../contract.ts";

const Styles = createContext(tabs());

// Tabs are styled for a horizontal list only, and tell their views apart by
// strings, which Base UI leaves untyped. A root's type doesn't reach its tabs,
// so each tab's value is only checked to be a string.
export type TabsRootProps<Value extends string = string> = Omit<
  Contract<ComponentProps<typeof BaseTabs.Root>>,
  "orientation" | "value" | "defaultValue" | "onValueChange"
> & {
  /** The open view's tab, when it's controlled. */
  value?: Value;
  defaultValue?: Value;
  /**
   * Called with the tab that opens, and why, such as a person choosing it
   * rather than the open tab going away.
   */
  onValueChange?: (value: Value, details: BaseTabs.Root.ChangeEventDetails) => void;
  /**
   * `underline` shows views of one thing, such as a finding's summary and
   * evidence. `segmented` switches between parallel things of one kind, such
   * as runs, in a compact space.
   */
  appearance?: NonNullable<TabsVariant["appearance"]>;
};
export type TabsListProps = Contract<ComponentProps<typeof BaseTabs.List>>;
export type TabsTabProps = Omit<Contract<ComponentProps<typeof BaseTabs.Tab>>, "value"> & {
  value: string;
};
export type TabsPanelProps = Omit<Contract<ComponentProps<typeof BaseTabs.Panel>>, "value"> & {
  value: string;
};

/**
 * Views of related content, one at a time, such as a finding's summary and
 * evidence, or one run among several. Build it from a `List` of `Tab`s and a
 * `Panel` for each, matched by their `value`.
 *
 * ## When to use
 *
 * - **Underline**, the default, for views of one thing, such as a finding's
 *   summary and evidence.
 * - **Segmented** to switch between parallel things of one kind, such as
 *   runs, in a compact space like the evidence pane.
 * - A disabled tab for a view that isn't available yet.
 *
 * Labels stay on one line, and the list scrolls when the tabs don't fit.
 *
 * ## Avoid
 *
 * - Moving between the views of a workspace: use `Navigation`.
 * - Detail a person shows or hides in place: use a `Disclosure`.
 *
 * ## Accessibility
 *
 * - A tab list, with each tab naming its panel. Where a label alone doesn't
 *   say what a tab is, such as a run's number, name it with `aria-label`,
 *   and name the list too.
 * - Arrow keys move between tabs, looping at the ends, and Home and End go to
 *   the first and last. Enter or Space selects the focused tab.
 * - A disabled tab can be focused, but not selected.
 * - Focus tints a tab and underlines its label. The panel follows in the tab
 *   order, and focus marks its leading edge.
 * - Forced colors keep the selected tab's edge.
 */
function Root<Value extends string>({ appearance, onValueChange, ...props }: TabsRootProps<Value>) {
  const styles = tabs({ appearance });
  return (
    <Styles.Provider value={styles}>
      <BaseTabs.Root
        {...props}
        // Base UI reports no tab once none it could open is left, which leaves nothing to call with.
        onValueChange={(value: Value | null, details) => {
          if (value !== null) onValueChange?.(value, details);
        }}
        className={styles.root}
      />
    </Styles.Provider>
  );
}

function List(props: TabsListProps) {
  return <BaseTabs.List {...props} className={useContext(Styles).list} />;
}

function Tab(props: TabsTabProps) {
  return <BaseTabs.Tab {...props} className={useContext(Styles).tab} />;
}

function Panel(props: TabsPanelProps) {
  return <BaseTabs.Panel {...props} className={useContext(Styles).panel} />;
}

/** Views of related content, one at a time. `Root` says how to use it. */
export const Tabs = { Root, List, Tab, Panel };
