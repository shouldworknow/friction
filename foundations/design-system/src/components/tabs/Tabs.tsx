import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { TrendingDown, TrendingUp } from "lucide-react";
import { type ComponentProps, createContext, useContext } from "react";

import { type TabsVariant, tabs } from "../../../styled-system/recipes";
import { Badge } from "../badge/Badge.tsx";
import type { Contract } from "../contract.ts";
import { formatCount, formatNumber } from "../figures/format.ts";

const Styles = createContext(tabs());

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
  /** How many things its view holds, such as improvements. */
  count?: number;
  /** Whether what it counts is for better or worse, which colors the count unless it's zero. */
  change?: "better" | "worse";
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
 * - A **count** where how many things a view holds helps decide whether to
 *   open it, such as improvements and regressions. Say with `change` which
 *   are for better and which for worse.
 *
 * Labels stay on one line, and the list scrolls when the tabs don't fit.
 *
 * ## Avoid
 *
 * - Moving between the views of a workspace: use `Navigation`.
 * - A count of everything a view holds, which helps nobody choose.
 * - Detail a person shows or hides in place: use a `Disclosure`.
 *
 * ## Accessibility
 *
 * - A tab list, with each tab naming its panel. Where a label alone doesn't
 *   say what a tab is, such as a run's number, name it with `aria-label`,
 *   and name the list too.
 * - A count is heard with a unit, such as "Improvements (2 items)". Its
 *   color never says alone which way things went: the label does too.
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
        // Base UI passes null once no tab is left that it could open.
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

function Tab({ count, change, children, ...props }: TabsTabProps) {
  const styles = useContext(Styles);
  return (
    <BaseTabs.Tab {...props} className={styles.tab}>
      {children}
      {count !== undefined && (
        <>
          <TabCount count={count} change={change} />
          <span className={styles.spoken}>{` (${formatCount(count, "item", "items")})`}</span>
        </>
      )}
    </BaseTabs.Tab>
  );
}

const ways = { better: TrendingUp, worse: TrendingDown };

const TabCount = ({ count, change }: { count: number; change: "better" | "worse" | undefined }) => (
  <span aria-hidden>
    {change && count > 0 ? (
      <Badge tone={change} icon={ways[change]}>
        {formatNumber(count)}
      </Badge>
    ) : (
      <Badge>{formatNumber(count)}</Badge>
    )}
  </span>
);

function Panel(props: TabsPanelProps) {
  return <BaseTabs.Panel {...props} className={useContext(Styles).panel} />;
}

/** Views of related content, one at a time. `Root` says how to use it. */
export const Tabs = { Root, List, Tab, Panel };
