import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Progress } from "./Progress.tsx";

const meta = {
  title: "Components/Feedback/Progress",
  component: Progress,
} satisfies Meta<typeof Progress>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: { label: "Runs", value: 3, max: 8, valueText: "3 of 8 finished" },
};

/**
 * How much of a task is done, in a neutral fill, and in words beside its
 * label, such as the runs of an investigation that have finished.
 */
export const Counted: Story = {
  args: { label: "Runs", value: 3, max: 8, valueText: "3 of 8 finished" },
};

/** Without words of its own, it says how much is done as a percentage. */
export const Percentage: Story = {
  args: { label: "Recording evidence", value: 40 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("40%")).toBeVisible();
    await expect(canvas.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "40%");
  },
};

/**
 * Before how much there is to do is known, the bar pulses gently, and says
 * nothing it doesn't know.
 */
export const NotKnownYet: Story = {
  name: "Not known yet",
  args: { label: "Preparing runs", value: null },
};

/** What's under way can be said in words while how much isn't known. */
export const SaidInWords: Story = {
  name: "Said in words",
  args: { label: "Runs", value: null, valueText: "Preparing" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Preparing")).toBeVisible();
    await expect(canvas.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "Preparing");
  },
};
