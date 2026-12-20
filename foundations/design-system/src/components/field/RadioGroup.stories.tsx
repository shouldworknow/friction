import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { settled } from "../testing.ts";
import { RadioGroup } from "./RadioGroup.tsx";

const meta = {
  title: "Components/RadioGroup",
  component: RadioGroup,
  tags: ["draft"],
  args: {
    label: "Runs to repeat",
    defaultValue: "all",
    options: [
      {
        value: "all",
        label: "All 5 Runs",
        description: "Shows whether the Change helped everywhere.",
      },
      { value: "affected", label: "The 4 Runs with this Finding" },
    ],
    onValueChange: fn(),
  },
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * One choice among a few options, all visible. Arrow keys move between them,
 * and focus underlines the option's label.
 */
export const RunsToRepeat: Story = {
  play: async ({ args, canvas, userEvent }) => {
    const group = canvas.getByRole("radiogroup", { name: "Runs to repeat" });
    await expect(group).toBeVisible();
    const all = canvas.getByRole("radio", { name: "All 5 Runs" });
    const affected = canvas.getByRole("radio", { name: "The 4 Runs with this Finding" });
    await expect(all).toBeChecked();
    await expect(all).toHaveAccessibleDescription("Shows whether the Change helped everywhere.");

    await userEvent.click(canvas.getByText("The 4 Runs with this Finding"));
    await expect(affected).toBeChecked();
    await expect(args.onValueChange).toHaveBeenLastCalledWith("affected", expect.anything());
    await expect(affected.querySelector("svg")).toBeVisible();

    await userEvent.keyboard("{ArrowUp}");
    await expect(all).toBeChecked();
    await expect(all).toHaveFocus();
    await settled();
    await expect(getComputedStyle(canvas.getByText("All 5 Runs")).textDecorationLine).toBe(
      "underline",
    );
  },
};
