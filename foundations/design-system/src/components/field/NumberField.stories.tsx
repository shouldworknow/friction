import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { Reading } from "../layout/Layout.tsx";
import { NumberField } from "./NumberField.tsx";
import { present } from "../testing.ts";

const meta = {
  title: "Components/Forms/Number field",
  component: NumberField,
  args: {
    label: "Timeout",
    description: "How long an actor may take over one step.",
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

/** Try each prop. */
export const Playground: Story = {};

/**
 * A number with its unit inside its edge, heard with its hint, and narrow
 * enough that the unit stays near it. The arrow keys step it, ten steps at a
 * time with Shift, and Alt steps it no finer.
 */
export const Timeout: Story = {
  play: async ({ args, canvas, userEvent }) => {
    const input = canvas.getByRole("textbox", { name: "Timeout" });
    await expect(input).toHaveAccessibleDescription(
      "How long an actor may take over one step. seconds",
    );
    await userEvent.click(input);
    await userEvent.keyboard("{ArrowUp}");
    await expect(input).toHaveValue("31");
    await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");
    await expect(input).toHaveValue("41");
    await expect(args.onValueChange).toHaveBeenLastCalledWith(41);
    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}");
    await expect(input).toHaveValue("42");
    await expect(present(input.parentElement).getBoundingClientRect().width).toBeLessThan(200);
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
    await userEvent.tripleClick(input);
    await userEvent.keyboard("5000{Tab}");
    await expect(input).toHaveValue("3,600");
    // Home and End go to its limits.
    await userEvent.click(input);
    await userEvent.keyboard("{Home}");
    await expect(input).toHaveValue("1");
    await userEvent.keyboard("{End}");
    await expect(input).toHaveValue("3,600");
    // Whole numbers, as its step is.
    await userEvent.tripleClick(input);
    await userEvent.keyboard("2.5{Tab}");
    await expect(input).not.toHaveValue("2.5");
  },
};

/** A fractional step lets it take fractions, as precise as the step. */
export const Fractions: Story = {
  args: { label: "Pause between steps", suffix: "seconds", step: 0.5, defaultValue: 1 },
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole("textbox", { name: "Pause between steps" });
    await userEvent.click(input);
    await userEvent.keyboard("{ArrowUp}");
    await expect(input).toHaveValue("1.5");
    await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");
    await expect(input).toHaveValue("6.5");
  },
};

/** Invalid, it says why, and its edge turns red. */
export const Invalid: Story = {
  args: { error: "Give an actor at least 5 seconds; most steps take a few.", defaultValue: 2 },
  play: async ({ canvas }) => {
    const input = canvas.getByRole("textbox", { name: "Timeout" });
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAccessibleDescription(/at least 5 seconds/);
  },
};
