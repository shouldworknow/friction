import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ComponentProps } from "react";

import { tabs } from "../../../styled-system/recipes";
import type { Contract } from "../contract.ts";

const styles = tabs();

// Tabs are styled for a horizontal list only.
export type TabsRootProps = Omit<Contract<ComponentProps<typeof BaseTabs.Root>>, "orientation">;
export type TabsListProps = Contract<ComponentProps<typeof BaseTabs.List>>;
export type TabsTabProps = Contract<ComponentProps<typeof BaseTabs.Tab>>;
export type TabsPanelProps = Contract<ComponentProps<typeof BaseTabs.Panel>>;

function Root(props: TabsRootProps) {
  return <BaseTabs.Root {...props} className={styles.root} />;
}

function List(props: TabsListProps) {
  return <BaseTabs.List {...props} className={styles.list} />;
}

function Tab(props: TabsTabProps) {
  return <BaseTabs.Tab {...props} className={styles.tab} />;
}

function Panel(props: TabsPanelProps) {
  return <BaseTabs.Panel {...props} className={styles.panel} />;
}

/**
 * Views of related content, one at a time, such as a Finding's summary and
 * Evidence. Arrow keys move between tabs.
 */
export const Tabs = { Root, List, Tab, Panel };
