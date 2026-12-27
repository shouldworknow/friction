import type { Meta, StoryObj } from "@storybook/react-vite";

import { BeforeAfter } from "./BeforeAfter.tsx";

const meta = {
  title: "Components/Data/BeforeAfter",
  component: BeforeAfter,
  args: { before: { shown: 3, cameUp: 3 }, after: { shown: 1, cameUp: 4 } },
} satisfies Meta<typeof BeforeAfter>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/**
 * Where something never came up after a change, "0 of 0" would read like
 * success. It says that it never came up instead.
 */
export const NeverCameUp: Story = {
  name: "Never came up",
  args: { before: { shown: 3, cameUp: 9 }, after: { shown: 0, cameUp: 0 } },
};
