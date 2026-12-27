import type { Meta, StoryObj } from "@storybook/react-vite";

import { settled } from "../testing.ts";
import { Tabs } from "./Tabs.tsx";

const meta = {
  title: "Components/Navigation/Tabs",
  component: Tabs.Root,
  subcomponents: { "Tabs.List": Tabs.List, "Tabs.Tab": Tabs.Tab, "Tabs.Panel": Tabs.Panel },
} satisfies Meta<typeof Tabs.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

function FindingTabs() {
  return (
    <Tabs.Root defaultValue="summary">
      <Tabs.List>
        <Tabs.Tab value="summary">Summary</Tabs.Tab>
        <Tabs.Tab value="evidence">Evidence</Tabs.Tab>
        <Tabs.Tab value="runs" disabled>
          Runs
        </Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="summary">
        Agents believe the cycle ends on the date they asked for.
      </Tabs.Panel>
      <Tabs.Panel value="evidence">Run 2, step 7: the server replied ok.</Tabs.Panel>
      <Tabs.Panel value="runs">Five runs.</Tabs.Panel>
    </Tabs.Root>
  );
}

/**
 * Views of a finding, underlined. Arrow keys move between tabs, and Enter
 * selects one; a disabled tab can be focused but not selected.
 */
export const ViewsOfAFinding = {
  name: "Views of a finding",
  render: FindingTabs,
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}{Enter}{ArrowLeft}{Enter}");
    await settled();
  },
} satisfies Story;

const runs = ["1", "2", "3", "4", "5"];

/**
 * Segmented tabs switch between parallel things of the same kind, such as the
 * runs of an investigation, in a compact space like the evidence pane.
 */
export const Segmented = {
  render: () => (
    <Tabs.Root defaultValue="2" appearance="segmented">
      <Tabs.List aria-label="Run">
        {runs.map((run) => (
          <Tabs.Tab key={run} value={run} aria-label={`Run ${run}`}>
            {run}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {runs.map((run) => (
        <Tabs.Panel key={run} value={run}>
          Run {run}: create_cycle stored 22 January.
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Run 3" }));
    await settled();
  },
} satisfies Story;

/**
 * A count beside a label says how many things a view holds. What went better
 * or worse takes the colors and shapes of a change, and none stays neutral.
 */
export const Counts = {
  render: () => (
    <Tabs.Root defaultValue="improvements">
      <Tabs.List aria-label="What the change did">
        <Tabs.Tab value="improvements" count={2} change="better">
          Improvements
        </Tabs.Tab>
        <Tabs.Tab value="regressions" count={0} change="worse">
          Regressions
        </Tabs.Tab>
        <Tabs.Tab value="sources">Sources</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="improvements">
        Fewer agents tried again after picking overlapping dates.
      </Tabs.Panel>
    </Tabs.Root>
  ),
} satisfies Story;

/** Keyboard focus tints a tab and underlines its label, and marks a panel's leading edge. */
export const KeyboardFocus: Story = {
  name: "Keyboard focus",
  render: FindingTabs,
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await userEvent.tab();
    await settled();
  },
};

/** Labels stay on one line, and the list scrolls when the tabs don't fit. */
export const Narrow = {
  render: () => (
    <div style={{ width: "12rem" }}>
      <Tabs.Root defaultValue="summary">
        <Tabs.List>
          <Tabs.Tab value="summary">Summary</Tabs.Tab>
          <Tabs.Tab value="evidence">Supporting evidence</Tabs.Tab>
          <Tabs.Tab value="runs">Runs</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="summary">
          Agents believe the cycle ends on the date they asked for.
        </Tabs.Panel>
      </Tabs.Root>
    </div>
  ),
  play: async ({ canvas }) => {
    const list = canvas.getByRole("tablist");
    list.scrollLeft = list.scrollWidth;
  },
} satisfies Story;
