import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ComponentProps } from "react";

import { tabs } from "../../../styled-system/recipes";
import type { Contract } from "../contract.ts";

const styles = tabs();

// Tabs are styled for a horizontal list only.
function Root(props: Omit<Contract<ComponentProps<typeof BaseTabs.Root>>, "orientation">) {
  return <BaseTabs.Root {...props} className={styles.root} />;
}

function List(props: Contract<ComponentProps<typeof BaseTabs.List>>) {
  return <BaseTabs.List {...props} className={styles.list} />;
}

function Tab(props: Contract<ComponentProps<typeof BaseTabs.Tab>>) {
  return <BaseTabs.Tab {...props} className={styles.tab} />;
}

function Panel(props: Contract<ComponentProps<typeof BaseTabs.Panel>>) {
  return <BaseTabs.Panel {...props} className={styles.panel} />;
}

/**
 * Views of related content, one at a time, such as a Finding's summary and
 * Evidence. Arrow keys move between tabs.
 */
export const Tabs = { Root, List, Tab, Panel };
