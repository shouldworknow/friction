import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { type ComponentProps, createContext, useContext } from "react";

import { type TabsVariant, tabs } from "../../../styled-system/recipes";
import type { Contract } from "../contract.ts";

const Styles = createContext(tabs());

// Tabs are styled for a horizontal list only.
export type TabsRootProps = Omit<Contract<ComponentProps<typeof BaseTabs.Root>>, "orientation"> & {
  /**
   * `underline` shows views of one thing, such as a Finding's summary and
   * Evidence. `segmented` switches between parallel things of one kind, such
   * as Runs, in a compact space.
   */
  appearance?: NonNullable<TabsVariant["appearance"]>;
};
export type TabsListProps = Contract<ComponentProps<typeof BaseTabs.List>>;
export type TabsTabProps = Contract<ComponentProps<typeof BaseTabs.Tab>>;
export type TabsPanelProps = Contract<ComponentProps<typeof BaseTabs.Panel>>;

function Root({ appearance = "underline", ...props }: TabsRootProps) {
  const styles = tabs({ appearance });
  return (
    <Styles.Provider value={styles}>
      <BaseTabs.Root {...props} className={styles.root} />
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

/**
 * Views of related content, one at a time, such as a Finding's summary and
 * Evidence, or one Run among several. Arrow keys move between tabs.
 */
export const Tabs = { Root, List, Tab, Panel };
