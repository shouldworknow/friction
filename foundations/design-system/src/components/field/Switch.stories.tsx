import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { Stack } from "../layout/Layout.tsx";
import { resolvedColor, settled, systemColor, whenForced } from "../testing.ts";
import { Switch } from "./Switch.tsx";

const meta = {
  title: "Components/Forms/Switch",
  component: Switch,
  tags: ["draft"],
  args: {
    label: "Record screenshots",
    description: "Each Step keeps a screenshot as Evidence. Runs take a little longer.",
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
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const control = canvas.getByRole("switch", { name: args.label });
    await expect(control).toHaveAccessibleDescription(args.description!);
    await expect(control).not.toBeChecked();
    const thumb = control.firstElementChild!;
    const off = thumb.getBoundingClientRect().left;

    await userEvent.click(canvas.getByText(args.label));
    await expect(control).toBeChecked();
    await expect(args.onCheckedChange).toHaveBeenLastCalledWith(true, expect.anything());
    await settled();
    await expect(getComputedStyle(control).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("choice.checked", canvasElement)),
    );
    // The thumb sits as far from the end as it did from the start.
    const track = control.getBoundingClientRect();
    const on = thumb.getBoundingClientRect();
    await expect(track.right - on.right).toBeCloseTo(off - track.left, 0);

    await userEvent.keyboard(" ");
    await expect(control).not.toBeChecked();

    // Its hint lines up with its label, past the control.
    const hint = canvas.getByText(args.description!);
    await expect(hint.getBoundingClientRect().left).toBe(
      canvas.getByText(args.label).getBoundingClientRect().left,
    );
  },
};

/** On, off and unavailable, which fades. */
export const States: Story = {
  render: () => (
    <Stack gap={3}>
      <Switch label="Record screenshots" defaultChecked />
      <Switch label="Record network requests" />
      <Switch label="Share Findings with the workspace" disabled defaultChecked />
    </Stack>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch", { name: "Record screenshots" })).toBeChecked();
    await expect(
      canvas.getByRole("switch", { name: "Share Findings with the workspace" }),
    ).toHaveAttribute("data-disabled");
  },
};
