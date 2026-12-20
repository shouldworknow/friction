import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import { Tabs } from "./Tabs.tsx";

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

const meta = {
  title: "Components/Tabs",
  component: FindingTabs,
} satisfies Meta<typeof FindingTabs>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Views of a Finding. Arrow keys move between tabs; disabled tabs can be focused but not selected. */
export const Finding: Story = {
  play: async ({ canvas, userEvent, step }) => {
    const summary = canvas.getByRole("tab", { name: "Summary" });
    const evidence = canvas.getByRole("tab", { name: "Evidence" });

    await step("shows the default tab", async () => {
      await expect(summary).toHaveAttribute("aria-selected", "true");
      await expect(canvas.getByRole("tabpanel")).toHaveTextContent("Agents believe");
    });

    await step("selects a tab on click", async () => {
      await userEvent.click(evidence);
      await expect(evidence).toHaveAttribute("aria-selected", "true");
      // The previous panel stays until its exit transition ends.
      await waitFor(() => expect(canvas.getByRole("tabpanel")).toHaveTextContent("Run 2, step 7"));
    });

    await step("moves with arrow keys, and can't select a disabled tab", async () => {
      const runs = canvas.getByRole("tab", { name: "Runs" });
      await userEvent.keyboard("{ArrowRight}");
      await expect(runs).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      await expect(runs).toHaveAttribute("aria-selected", "false");
      await userEvent.keyboard("{ArrowRight}{Enter}");
      await expect(summary).toHaveAttribute("aria-selected", "true");
    });
  },
};
