import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { token } from "../../../styled-system/tokens";
import {
  computedStyle,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
  present,
} from "../testing.ts";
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
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const group = canvas.getByRole("radiogroup", { name: "Runs to repeat" });
    await expect(group).toBeVisible();
    const all = canvas.getByRole("radio", { name: "All 5 runs" });
    const affected = canvas.getByRole("radio", { name: "The 4 runs with this finding" });
    await expect(all).toBeChecked();
    await expect(all).toHaveAccessibleDescription("Shows whether the change helped everywhere.");

    await userEvent.click(canvas.getByText("The 4 runs with this finding"));
    await expect(affected).toBeChecked();
    await expect(args.onValueChange).toHaveBeenLastCalledWith("affected", expect.anything());
    await expect(affected.querySelector("svg")).toBeVisible();
    await settled();
    // A ring with a dot, both in the checked color.
    await expect(computedStyle(affected, "border-top-color", "color")).toEqual(
      whenForced(
        { "border-top-color": systemColor("CanvasText"), color: systemColor("CanvasText") },
        {
          "border-top-color": resolvedColor("choice.checked", canvasElement),
          color: resolvedColor("choice.checked", canvasElement),
        },
      ),
    );

    await userEvent.keyboard("{ArrowUp}");
    await expect(all).toBeChecked();
    await expect(all).toHaveFocus();
    await settled();
    await expect(getComputedStyle(canvas.getByText("All 5 runs")).textDecorationLine).toBe(
      "underline",
    );
  },
};

/** A choice that isn't available fades as a whole, its name and hints included. */
export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvas, userEvent }) => {
    const affected = canvas.getByRole("radio", { name: "The 4 runs with this finding" });
    await userEvent.click(canvas.getByText("The 4 runs with this finding"));
    await expect(affected).not.toBeChecked();
    const faded = token("opacity.disabled");
    await expect(getComputedStyle(canvas.getByText("Runs to repeat")).opacity).toBe(faded);
    for (const radio of canvas.getAllByRole("radio")) {
      await expect(
        getComputedStyle(present(present(radio.closest("label")).parentElement)).opacity,
      ).toBe(faded);
    }
  },
};

/**
 * An option that isn't available fades and can't be chosen, while its hint,
 * which says why, stays readable.
 */
export const UnavailableOption: Story = {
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
  play: async ({ args, canvas, userEvent }) => {
    const affected = canvas.getByRole("radio", { name: "The 4 runs with this finding" });
    await userEvent.click(canvas.getByText("The 4 runs with this finding"));
    await expect(affected).not.toBeChecked();
    await expect(args.onValueChange).not.toHaveBeenCalled();
    const label = present(affected.closest("label"));
    await expect(computedStyle(label, "opacity", "cursor")).toEqual({
      opacity: token("opacity.disabled"),
      cursor: "not-allowed",
    });
    const hint = canvas.getByText("Available once the investigation finishes.");
    await expect(getComputedStyle(present(hint.parentElement)).opacity).toBe("1");
    // The other option stays available.
    const all = canvas.getByRole("radio", { name: "All 5 runs" });
    await expect(getComputedStyle(present(all.closest("label"))).opacity).toBe("1");
  },
};
