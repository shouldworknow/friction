import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { onPlatform } from "../testing.ts";
import { Shortcut } from "./Shortcut.tsx";

const meta = {
  title: "Components/Shortcut",
  component: Shortcut,
  tags: ["draft"],
  args: { keys: "Mod+Shift+P" },
  beforeEach: onPlatform("windows"),
} satisfies Meta<typeof Shortcut>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/** The keys as this platform names them, spoken in words. */
export const OnWindows: Story = {
  name: "On Windows",
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Ctrl Shift P")).toHaveAttribute("aria-hidden", "true");
    await expect(canvas.getByText("Control Shift P")).toBeInTheDocument();
  },
};

/** A Mac's symbols, in its order. */
export const OnAMac: Story = {
  name: "On a Mac",
  beforeEach: onPlatform("mac"),
  play: async ({ canvas }) => {
    await expect(canvas.getByText("⇧⌘P")).toHaveAttribute("aria-hidden", "true");
    await expect(canvas.getByText("Shift Command P")).toBeInTheDocument();
  },
};

/**
 * Beside a control that announces its shortcut itself, through
 * `aria-keyshortcuts`, the keys are only for the eye.
 */
export const Decorative: Story = {
  args: { keys: "Escape", decorative: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Esc")).toHaveAttribute("aria-hidden", "true");
  },
};
