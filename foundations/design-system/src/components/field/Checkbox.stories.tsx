import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { token } from "../../../styled-system/tokens";
import { Stack } from "../layout/Layout.tsx";
import { resolvedColor, settled, systemColor, whenForced, present } from "../testing.ts";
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
export const TurnedOnAndOff: Story = {
  name: "Turned on and off",
  args: { description: "4 of the 5 runs. The others didn’t show it." },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const checkbox = canvas.getByRole("checkbox", { name: args.label });
    await expect(checkbox).toHaveAccessibleDescription(present(args.description));
    await expect(checkbox).not.toBeChecked();
    const text = canvas.getByText(args.label);
    await expect(present(checkbox.closest("label")).getBoundingClientRect().right).toBe(
      text.getBoundingClientRect().right,
    );

    await userEvent.click(text);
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

/** Related choices, each on its own line. One that isn't available fades. */
export const Several: Story = {
  render: () => (
    <Stack gap={3}>
      <Checkbox label="Repeat only the runs with this finding" defaultChecked />
      <Checkbox label="Tell me when the comparison is ready" />
      <Checkbox label="Keep the earlier runs’ records" disabled defaultChecked />
    </Stack>
  ),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getAllByRole("checkbox")).toHaveLength(3);
    const disabled = canvas.getByRole("checkbox", { name: "Keep the earlier runs’ records" });
    await expect(disabled).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(canvas.getByText("Keep the earlier runs’ records"));
    await expect(disabled).toBeChecked();
    await expect(
      getComputedStyle(present(present(disabled.closest("label")).parentElement)).opacity,
    ).toBe(token("opacity.disabled"));
  },
};
