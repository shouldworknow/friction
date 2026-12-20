import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { computedStyle, resolvedColor, settled } from "../testing.ts";
import { Button } from "./Button.tsx";

const meta = {
  title: "Components/Button",
  component: Button,
  tags: ["draft"],
  args: { children: "Start Investigation", onClick: fn() },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The main action in a view. Use one at most. */
export const Primary: Story = {
  args: { tone: "primary" },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Start Investigation" });
    await expect(getComputedStyle(button).backgroundColor).toBe(
      resolvedColor("accent.solid", canvasElement),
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
    await expect(
      computedStyle(button, "background-color", "text-decoration-line", "outline-style"),
    ).toEqual({
      "background-color": resolvedColor("focus.background", canvasElement),
      "text-decoration-line": "underline",
      "outline-style": "none",
    });
    await userEvent.keyboard("{Enter}");
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

/** An action that isn't available yet. It ignores clicks. */
export const Disabled: Story = {
  args: { tone: "primary", disabled: true },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Start Investigation" });
    await expect(button).toBeDisabled();
    // Disabled styles must win over the tone's, which come later in the cascade.
    await expect(getComputedStyle(button).backgroundColor).toBe(
      resolvedColor("surface.sunken", canvasElement),
    );
    await userEvent.click(button);
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};
