import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { Stack } from "../layout/Layout.tsx";
import { settled } from "../testing.ts";
import { Switch } from "./Switch.tsx";

const meta = {
  title: "Components/Forms/Switch",
  component: Switch,
  args: {
    label: "Record screenshots",
    description: "Each step keeps a screenshot as evidence. Runs take a little longer.",
    onCheckedChange: fn(),
  },
} satisfies Meta<typeof Switch>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/**
 * A setting that takes effect at once, turned on or off by clicking it or its
 * label, or with Space. Its thumb slides to the end, and focus underlines the
 * label, as on other controls.
 */
export const TurnedOnAndOff: Story = {
  name: "Turned on and off",
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await settled();
  },
};

/** On, off and unavailable, which fades. */
export const States = {
  render: () => (
    <Stack gap={3}>
      <Switch label="Record screenshots" defaultChecked />
      <Switch label="Record network requests" />
      <Switch label="Share findings with the workspace" disabled defaultChecked />
    </Stack>
  ),
} satisfies Story;
