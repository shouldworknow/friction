import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { Reading } from "../layout/Layout.tsx";
import { NumberField } from "./NumberField.tsx";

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
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("textbox", { name: "Timeout" }));
    await userEvent.keyboard("{ArrowUp}{Shift>}{ArrowUp}{/Shift}{ArrowUp}");
  },
};

/** It says numbers as Friction does, and keeps them within its limits once a person moves on. */
export const Limits: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tripleClick(canvas.getByRole("textbox", { name: "Timeout" }));
    await userEvent.keyboard("2.5{Tab}");
  },
};

/** A fractional step lets it take fractions, as precise as the step. */
export const Fractions = {
  args: { label: "Pause between steps", suffix: "seconds", step: 0.5, defaultValue: 1 },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("textbox", { name: "Pause between steps" }));
    await userEvent.keyboard("{ArrowUp}{Shift>}{ArrowUp}{/Shift}");
  },
} satisfies Story;

/** Invalid, it says why, and its edge turns red. */
export const Invalid = {
  args: { error: "Give an actor at least 5 seconds; most steps take a few.", defaultValue: 2 },
} satisfies Story;
