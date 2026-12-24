import type { Meta, StoryObj } from "@storybook/react-vite";

import { onPlatform } from "../testing.ts";
import { Shortcut, ShortcutCap } from "./Shortcut.tsx";

const meta = {
  title: "Components/Layout and text/Shortcut",
  component: Shortcut,
  args: { keys: "Mod+Shift+P" },
  beforeEach: onPlatform("windows"),
} satisfies Meta<typeof Shortcut>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/** The keys as this platform names them, plain, spoken in words. */
export const OnWindows: Story = {
  name: "On Windows",
};

/**
 * A Mac's modifiers, in its order, drawn rather than set in type, so they
 * sit level with the letters whatever the font has.
 */
export const OnAMac: Story = {
  name: "On a Mac",
  beforeEach: onPlatform("mac"),
};

/**
 * In the list of shortcuts, a shortcut's keys share one cap, so each reads
 * as one shortcut, and a row's two shortcuts as two.
 */
export const OnACap = {
  name: "On a cap",
  tags: ["!autodocs"],
  render: (args) => <ShortcutCap {...args} />,
} satisfies Story;

/**
 * Beside a control that announces its shortcut itself, through
 * `aria-keyshortcuts`, the keys are only for the eye.
 */
export const Decorative: Story = {
  args: { keys: "Escape", decorative: true },
};
