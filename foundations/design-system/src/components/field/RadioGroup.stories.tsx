import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { settled } from "../testing.ts";
import { RadioGroup } from "./RadioGroup.tsx";

const meta = {
  title: "Components/Forms/Radio group",
  component: RadioGroup,
  args: {
    label: "Runs to repeat",
    defaultValue: "all",
    options: [
      {
        value: "all",
        label: "All 5 runs",
        description: "Shows whether the change helped everywhere.",
      },
      { value: "affected", label: "The 4 runs with this finding" },
    ],
    onValueChange: fn(),
  },
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/**
 * One choice among a few options, all visible. Arrow keys move between them,
 * and focus underlines the option's label.
 */
export const RunsToRepeat: Story = {
  name: "Runs to repeat",
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await settled();
  },
};

/** A choice that isn't available fades as a whole, its name and hints included. */
export const Disabled = {
  args: { disabled: true },
} satisfies Story;

/**
 * An option that isn't available fades and can't be chosen, while its hint,
 * which says why, stays readable.
 */
export const UnavailableOption = {
  name: "Unavailable option",
  args: {
    options: [
      { value: "all", label: "All 5 runs" },
      {
        value: "affected",
        label: "The 4 runs with this finding",
        description: "Available once the investigation finishes.",
        disabled: true,
      },
    ],
  },
} satisfies Story;
