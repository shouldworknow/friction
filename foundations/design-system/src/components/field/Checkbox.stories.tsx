import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { Stack } from "../layout/Layout.tsx";
import { settled } from "../testing.ts";
import { Checkbox } from "./Checkbox.tsx";

const meta = {
  title: "Components/Forms/Checkbox",
  component: Checkbox,
  args: { label: "Repeat only the runs with this finding", onCheckedChange: fn() },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: { description: "4 of the 5 runs. The others didn’t show it." },
};

/**
 * A choice turned on or off, by clicking it or its label, or with Space.
 * Its edge strengthens under the pointer, and focus underlines the label, as
 * on other controls. The space beside the label doesn't respond.
 */
export const TurnedOnAndOff = {
  name: "Turned on and off",
  args: { description: "4 of the 5 runs. The others didn’t show it." },
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await settled();
  },
} satisfies Story;

/** Related choices, each on its own line. One that isn't available fades. */
export const Several = {
  render: () => (
    <Stack gap={3}>
      <Checkbox label="Repeat only the runs with this finding" defaultChecked />
      <Checkbox label="Tell me when the comparison is ready" />
      <Checkbox label="Keep the earlier runs’ records" disabled defaultChecked />
    </Stack>
  ),
} satisfies Story;
