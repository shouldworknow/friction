import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Stack } from "../../components/layout/Layout.tsx";
import { FindingFacts } from "./FindingFacts.tsx";

const meta = {
  title: "Patterns/FindingFacts",
  component: FindingFacts,
  tags: ["draft"],
} satisfies Meta<typeof FindingFacts>;

export default meta;
type Story = StoryObj<typeof meta>;

const five = [true, true, true, false, true];
const many = Array.from({ length: 40 }, (_, run) => run % 3 !== 0);

/**
 * How widespread a Finding is and how strong its Evidence, side by side on
 * dividers. Beneath a Finding's title they include its Observations; in a
 * list, only Runs and strength. Past ten Runs, the count stands alone, and a
 * Finding without Runs says nothing about them.
 */
export const Sizes: Story = {
  args: { runs: five, strength: "strong", observations: 9 },
  render: (args) => (
    <Stack gap={4}>
      <FindingFacts {...args} />
      <FindingFacts runs={five} strength="strong" size="compact" />
      <FindingFacts runs={many} strength="moderate" observations={31} />
      <FindingFacts strength="weak" observations={1} />
    </Stack>
  ),
  play: async ({ canvas }) => {
    const lists = canvas.getAllByRole("list").map((list) => list.textContent);
    await expect(lists).toEqual([
      "4 of 5 RunsStrong evidence9 Observations",
      "4 of 5 RunsStrong evidence",
      "26 of 40 RunsModerate evidence31 Observations",
      "Weak evidence1 Observation",
    ]);
    // Squares say which Runs beneath a title. A list leaves that to the Finding.
    await expect(canvas.getAllByRole("img")).toHaveLength(1);
  },
};
