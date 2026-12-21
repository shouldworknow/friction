import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { Reading } from "../layout/Layout.tsx";
import { NumberField } from "./NumberField.tsx";

const meta = {
  title: "Components/NumberField",
  component: NumberField,
  tags: ["draft"],
  args: {
    label: "Timeout",
    description: "How long an Actor may take over one Step.",
    suffix: "seconds",
    defaultValue: 30,
    min: 1,
    max: 3600,
    onValueChange: fn(),
  },
  decorators: [
    (Story) => (
      <Reading>
        <Story />
      </Reading>
    ),
  ],
} satisfies Meta<typeof NumberField>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A number with its unit inside its edge, heard with its hint. The arrow
 * keys step it, ten at a time with Shift.
 */
export const Timeout: Story = {
  play: async ({ args, canvas, userEvent }) => {
    const input = canvas.getByRole("textbox", { name: "Timeout" });
    await expect(input).toHaveAccessibleDescription(
      "How long an Actor may take over one Step. seconds",
    );
    await userEvent.click(input);
    await userEvent.keyboard("{ArrowUp}");
    await expect(input).toHaveValue("31");
    await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");
    await expect(input).toHaveValue("41");
    await expect(args.onValueChange).toHaveBeenLastCalledWith(41);
  },
};

/** It says numbers as Friction does, and keeps them within its limits once a person moves on. */
export const Limits: Story = {
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole("textbox", { name: "Timeout" });
    await userEvent.tripleClick(input);
    await userEvent.keyboard("1500{Tab}");
    await expect(input).toHaveValue("1,500");
    await userEvent.tripleClick(input);
    await userEvent.keyboard("0{Tab}");
    await expect(input).toHaveValue("1");
  },
};

/** Invalid, it says why, and its edge turns red. */
export const Invalid: Story = {
  args: { error: "Give an Actor at least 5 seconds; most Steps take a few.", defaultValue: 2 },
  play: async ({ canvas }) => {
    const input = canvas.getByRole("textbox", { name: "Timeout" });
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAccessibleDescription(/at least 5 seconds/);
  },
};
