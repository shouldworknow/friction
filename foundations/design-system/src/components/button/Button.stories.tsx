import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { token } from "../../../styled-system/tokens";
import {
  computedStyle,
  focusedControlStyle,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { Button } from "./Button.tsx";

const meta = {
  title: "Components/Button",
  component: Button,
  tags: ["draft"],
  args: { children: "Start Investigation", onClick: fn() },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The one action that completes a dialog or form. Views use secondary actions. */
export const Primary: Story = {
  args: { tone: "primary" },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Start Investigation" });
    await expect(getComputedStyle(button).backgroundColor).toBe(
      whenForced(systemColor("ButtonFace"), resolvedColor("accent.solid", canvasElement)),
    );
    await userEvent.click(button);
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

/** Every other action. The default. Focus tints it and underlines its label. */
export const Secondary: Story = {
  args: { children: "Compare" },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Compare" });
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await settled();
    const focused = focusedControlStyle(canvasElement);
    await expect(computedStyle(button, ...Object.keys(focused))).toEqual(focused);
    await userEvent.keyboard("{Enter}");
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

/** An action that isn't available yet. It fades and ignores clicks. */
export const Disabled: Story = {
  args: { tone: "primary", disabled: true },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Start Investigation" });
    await expect(button).toBeDisabled();
    await expect(getComputedStyle(button).opacity).toBe(token("opacity.disabled"));
    await userEvent.click(button);
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};
