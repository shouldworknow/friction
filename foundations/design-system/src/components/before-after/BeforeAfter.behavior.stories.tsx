import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { BeforeAfter } from "./BeforeAfter.tsx";
import { NeverCameUp } from "./BeforeAfter.stories.tsx";

const meta = {
  title: "Components/Data/BeforeAfter",
  component: BeforeAfter,
  tags: ["!dev", "!autodocs"],
  args: { before: { shown: 3, cameUp: 3 }, after: { shown: 1, cameUp: 1200 } },
} satisfies Meta<typeof BeforeAfter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ReadsAsOnePhrase: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toHaveTextContent("3 of 3 before, 1 of 1,200 after");
  },
};

export const ASideThatNeverCameUpHasNoCount: Story = {
  args: NeverCameUp.args ?? {},
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toHaveTextContent("3 of 9 before, never came up after");
  },
};
