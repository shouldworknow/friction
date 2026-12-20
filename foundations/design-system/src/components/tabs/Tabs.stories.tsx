import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { token } from "../../../styled-system/tokens";
import {
  computedStyle,
  focusedControlStyle,
  resolvedColor,
  resolvedLength,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { Tabs } from "./Tabs.tsx";

const meta = {
  title: "Components/Tabs",
  component: Tabs.Root,
  tags: ["draft"],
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
      <Tabs.Panel value="runs">Five Runs.</Tabs.Panel>
    </Tabs.Root>
  );
}

/** Views of a Finding. Arrow keys move between tabs; disabled tabs can be focused but not selected. */
export const Finding: Story = {
  render: FindingTabs,
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const summary = canvas.getByRole("tab", { name: "Summary" });
    const evidence = canvas.getByRole("tab", { name: "Evidence" });
    const runs = canvas.getByRole("tab", { name: "Runs" });

    await step("shows the default tab, underlined", async () => {
      await expect(summary).toHaveAttribute("aria-selected", "true");
      await expect(canvas.getByRole("tabpanel")).toHaveTextContent("Agents believe");
      await expect(getComputedStyle(summary).borderBottomColor).toBe(
        whenForced(systemColor("ButtonText"), resolvedColor("border.selected", canvasElement)),
      );
    });

    await step("selects a tab on click", async () => {
      await userEvent.click(evidence);
      await expect(evidence).toHaveAttribute("aria-selected", "true");
      // The previous panel stays until its exit transition ends.
      await settled();
      await expect(canvas.getByRole("tabpanel")).toHaveTextContent("Run 2, step 7");
    });

    await step("moves with arrow keys, and can't select a faded, disabled tab", async () => {
      await userEvent.keyboard("{ArrowRight}");
      await expect(runs).toHaveFocus();
      await expect(getComputedStyle(runs).opacity).toBe(token("opacity.disabled"));
      await userEvent.keyboard("{Enter}");
      await expect(runs).toHaveAttribute("aria-selected", "false");
      await userEvent.keyboard("{ArrowRight}{Enter}");
      await expect(summary).toHaveAttribute("aria-selected", "true");
    });
  },
};

/** Keyboard focus tints a tab and underlines its label, and marks a panel's leading edge. */
export const KeyboardFocus: Story = {
  render: FindingTabs,
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    await step("tints the focused tab", async () => {
      await userEvent.tab();
      await settled();
      const tab = canvas.getByRole("tab", { name: "Summary" });
      const focused = focusedControlStyle(canvasElement);
      await expect(computedStyle(tab, ...Object.keys(focused))).toEqual(focused);
    });

    await step("marks the focused panel's edge", async () => {
      await userEvent.tab();
      await settled();
      const panel = canvas.getByRole("tabpanel");
      await expect(panel).toHaveFocus();
      const width = resolvedLength("borderWidths.focus", canvasElement);
      const ring = resolvedColor("focus.ring", canvasElement);
      await expect(computedStyle(panel, "box-shadow", "outline-style", "outline-offset")).toEqual(
        whenForced(
          { "box-shadow": "none", "outline-style": "solid", "outline-offset": `-${width}` },
          {
            "box-shadow": `${ring} ${width} 0px 0px 0px inset`,
            "outline-style": "none",
            "outline-offset": width,
          },
        ),
      );
    });
  },
};

/** How many lines an element's text takes up. */
function lineCount(element: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(element);
  return new Set([...range.getClientRects()].map((rect) => rect.top)).size;
}

/** Labels stay on one line, and the list scrolls when the tabs don't fit. */
export const Narrow: Story = {
  render: () => (
    <div style={{ width: "12rem" }}>
      <Tabs.Root defaultValue="summary">
        <Tabs.List>
          <Tabs.Tab value="summary">Summary</Tabs.Tab>
          <Tabs.Tab value="evidence">Supporting Evidence</Tabs.Tab>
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
    const tabs = canvas.getAllByRole("tab");
    await expect(tabs.map(lineCount)).toEqual(tabs.map(() => 1));
    list.scrollLeft = list.scrollWidth;
    await expect(list.scrollLeft).toBeGreaterThan(0);
  },
};

const runs = ["1", "2", "3", "4", "5"];

/**
 * Segmented tabs switch between parallel things of the same kind, such as the
 * Runs of an Investigation, in a compact space like the Evidence pane.
 */
export const Segmented: Story = {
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
  play: async ({ canvas, canvasElement, userEvent }) => {
    const list = canvas.getByRole("tablist", { name: "Run" });
    const selected = canvas.getByRole("tab", { name: "Run 2" });
    await expect(selected).toHaveAttribute("aria-selected", "true");
    // A frame around the whole list, rather than a line beneath it.
    await expect(getComputedStyle(list).borderTopStyle).toBe("solid");
    await expect(computedStyle(selected, "background-color", "border-top-color")).toEqual(
      whenForced(
        {
          "background-color": systemColor("ButtonFace"),
          "border-top-color": systemColor("ButtonText"),
        },
        {
          "background-color": resolvedColor("surface.panel", canvasElement),
          "border-top-color": resolvedColor("border.control", canvasElement),
        },
      ),
    );
    await userEvent.click(canvas.getByRole("tab", { name: "Run 3" }));
    await settled();
    await expect(canvas.getByRole("tabpanel")).toHaveTextContent("Run 3");
  },
};
