import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { Stack } from "../layout/Layout.tsx";
import { resolvedColor, settled, systemColor, whenForced } from "../testing.ts";
import { Checkbox } from "./Checkbox.tsx";

const meta = {
  title: "Components/Checkbox",
  component: Checkbox,
  tags: ["draft"],
  args: { label: "Repeat only the Runs with this Finding", onCheckedChange: fn() },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A choice turned on or off, by clicking it or its label, or with Space.
 * Focus underlines the label, as on other controls.
 */
export const Toggle: Story = {
  args: { description: "4 of the 5 Runs. The others didn’t show it." },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const checkbox = canvas.getByRole("checkbox", { name: args.label });
    await expect(checkbox).toHaveAccessibleDescription(args.description!);
    await expect(checkbox).not.toBeChecked();

    await userEvent.click(canvas.getByText(args.label));
    await expect(checkbox).toBeChecked();
    await expect(args.onCheckedChange).toHaveBeenLastCalledWith(true, expect.anything());
    await settled();
    await expect(getComputedStyle(checkbox).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("choice.checked", canvasElement)),
    );
    await expect(checkbox.querySelector("svg")).toBeVisible();

    await userEvent.keyboard(" ");
    await expect(checkbox).not.toBeChecked();
    await userEvent.tab({ shift: true });
    await userEvent.tab();
    await settled();
    await expect(getComputedStyle(canvas.getByText(args.label)).textDecorationLine).toBe(
      "underline",
    );
  },
};

/** Related choices, each on its own line. */
export const Several: Story = {
  render: () => (
    <Stack gap={3}>
      <Checkbox label="Repeat only the Runs with this Finding" defaultChecked />
      <Checkbox label="Tell me when the Comparison is ready" />
      <Checkbox label="Keep the earlier Runs’ Records" disabled defaultChecked />
    </Stack>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("checkbox")).toHaveLength(3);
    await expect(
      canvas.getByRole("checkbox", { name: "Keep the earlier Runs’ Records" }),
    ).toHaveAttribute("aria-disabled", "true");
  },
};
