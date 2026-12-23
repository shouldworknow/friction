import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { keysShown, middle, onPlatform } from "../testing.ts";
import { Shortcut } from "./Shortcut.tsx";

const meta = {
  title: "Components/Layout and text/Shortcut",
  component: Shortcut,
  tags: ["draft"],
  args: { keys: "Mod+Shift+P" },
  beforeEach: onPlatform("windows"),
} satisfies Meta<typeof Shortcut>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/** The keys a shortcut shows, each on a cap of its own. */
const caps = (element: HTMLElement) => [...element.querySelectorAll<HTMLElement>("kbd kbd")];

/** The keys as this platform names them, each on its own cap, spoken in words. */
export const OnWindows: Story = {
  name: "On Windows",
  play: async ({ canvas, canvasElement }) => {
    await expect(caps(canvasElement).map((cap) => cap.textContent)).toEqual(["Ctrl", "Shift", "P"]);
    await expect(caps(canvasElement)[0]!.parentElement).toHaveAttribute("aria-hidden", "true");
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
    // Every cap a square of the same size, on one line, with its symbol at its middle.
    const sizes = caps(canvasElement).map(({ offsetWidth, offsetHeight }) => [
      offsetWidth,
      offsetHeight,
    ]);
    await expect(new Set(sizes.flat()).size).toBe(1);
    await expect(new Set(caps(canvasElement).map(middle)).size).toBe(1);
    await expect(middle(shift!.querySelector("svg")!)).toBeCloseTo(middle(shift!), 0);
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
    await expect(escape!.parentElement).toHaveAttribute("aria-hidden", "true");
  },
};
