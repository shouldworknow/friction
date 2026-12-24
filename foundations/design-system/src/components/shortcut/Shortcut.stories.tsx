import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { keysShown, middle, onPlatform, present } from "../testing.ts";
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

// The keys a shortcut shows.
const caps = (element: HTMLElement) => [...element.querySelectorAll<HTMLElement>("kbd kbd")];

/** The keys as this platform names them, plain, spoken in words. */
export const OnWindows: Story = {
  name: "On Windows",
  play: async ({ canvas, canvasElement }) => {
    await expect(caps(canvasElement).map((cap) => cap.textContent)).toEqual(["Ctrl", "Shift", "P"]);
    await expect(present(caps(canvasElement)[0]).parentElement).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await expect(canvas.getByText("Control Shift P")).toBeInTheDocument();
  },
};

/**
 * A Mac's modifiers, in its order, drawn rather than set in type, so they
 * sit level with the letters whatever the font has.
 */
export const OnAMac: Story = {
  name: "On a Mac",
  beforeEach: onPlatform("mac"),
  play: async ({ canvas, canvasElement }) => {
    await expect(keysShown(canvasElement)).toEqual(["icon:arrow-big-up", "icon:command", "P"]);
    const [shift] = caps(canvasElement);
    await expect(canvas.getByText("Shift Command P")).toBeInTheDocument();
    // Every key on one line, with its symbol level with the letter.
    await expect(new Set(caps(canvasElement).map(middle)).size).toBe(1);
    await expect(middle(present(present(shift).querySelector("svg")))).toBeCloseTo(
      middle(present(shift)),
      0,
    );
  },
};

/**
 * In the list of shortcuts, a shortcut's keys share one cap, so each reads
 * as one shortcut, and a row's two shortcuts as two.
 */
export const OnACap: Story = {
  name: "On a cap",
  // Only the list of shortcuts shows them so: off the docs page, still tested.
  tags: ["!autodocs"],
  render: (args) => <ShortcutCap {...args} />,
  play: async ({ canvasElement }) => {
    const shown = present(canvasElement.querySelector<HTMLElement>("kbd > span"));
    await expect(getComputedStyle(shown).borderTopWidth).toBe("1px");
    await expect(keysShown(canvasElement)).toEqual(["Ctrl", "Shift", "P"]);
  },
};

/**
 * Beside a control that announces its shortcut itself, through
 * `aria-keyshortcuts`, the keys are only for the eye.
 */
export const Decorative: Story = {
  args: { keys: "Escape", decorative: true },
  play: async ({ canvasElement }) => {
    const [escape] = caps(canvasElement);
    await expect(escape).toHaveTextContent("Esc");
    await expect(present(escape).parentElement).toHaveAttribute("aria-hidden", "true");
  },
};
