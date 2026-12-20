import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { token } from "../../../styled-system/tokens";
import { computedStyle, resolvedColor, settled } from "../testing.ts";
import { Tabs } from "./Tabs.tsx";

const meta = {
  title: "Components/Tabs",
  component: Tabs.Root,
  tags: ["draft"],
} satisfies Meta<typeof Tabs.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Views of a Finding. Arrow keys move between tabs; disabled tabs can be focused but not selected. */
export const Finding: Story = {
  render: () => (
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
  ),
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const summary = canvas.getByRole("tab", { name: "Summary" });
    const evidence = canvas.getByRole("tab", { name: "Evidence" });
    const runs = canvas.getByRole("tab", { name: "Runs" });
    const color = (role: string) => resolvedColor(role, canvasElement);

    await step("shows the default tab, underlined", async () => {
      await expect(summary).toHaveAttribute("aria-selected", "true");
      await expect(canvas.getByRole("tabpanel")).toHaveTextContent("Agents believe");
      await expect(getComputedStyle(summary).borderBottomColor).toBe(color("accent.solid"));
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

    await step("tints the focused tab and marks the focused panel's edge", async () => {
      await settled();
      await expect(computedStyle(summary, "background-color")["background-color"]).toBe(
        color("focus.background"),
      );
      await userEvent.tab();
      await settled();
      const focused = document.activeElement;
      await expect(focused?.getAttribute("role")).toBe("tabpanel");
      await expect(focused?.textContent).toContain("Agents believe");
      await expect(focused && computedStyle(focused, "box-shadow")["box-shadow"]).toContain(
        color("focus.ring"),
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
