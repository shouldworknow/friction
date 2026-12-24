import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { keysShown, middle, onPlatform, present } from "../testing.ts";
import { Shortcut } from "./Shortcut.tsx";
import { OnACap } from "./Shortcut.stories.tsx";

const meta = {
  title: "Components/Layout and text/Shortcut",
  tags: ["!dev", "!autodocs"],
  render: (args) => <Shortcut {...args} />,
  args: { keys: "Mod+Shift+P" },
  beforeEach: onPlatform("windows"),
} satisfies Meta<typeof Shortcut>;

export default meta;
type Story = StoryObj<typeof meta>;

const caps = (element: HTMLElement) => [...element.querySelectorAll("kbd kbd")];

const keysHiddenFromAssistiveTechnologies = (element: HTMLElement) =>
  caps(element).every((cap) => cap.closest("[aria-hidden=true]") !== null);

export const NamesKeysAsWindowsDoes: Story = {
  play: async ({ canvasElement }) => {
    await expect(keysShown(canvasElement)).toEqual(["Ctrl", "Shift", "P"]);
  },
};

export const SpokenInWordsInPlaceOfItsKeys: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText("Control Shift P")).toBeInTheDocument();
    await expect(keysHiddenFromAssistiveTechnologies(canvasElement)).toBe(true);
  },
};

export const DrawsAMacsModifiersInItsOrder: Story = {
  beforeEach: onPlatform("mac"),
  play: async ({ canvasElement }) => {
    await expect(keysShown(canvasElement)).toEqual(["icon:arrow-big-up", "icon:command", "P"]);
  },
};

export const SpokenAsAMacNamesKeys: Story = {
  beforeEach: onPlatform("mac"),
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Shift Command P")).toBeInTheDocument();
  },
};

export const SymbolsSitLevelWithLetters: Story = {
  beforeEach: onPlatform("mac"),
  play: async ({ canvasElement }) => {
    const [shift] = caps(canvasElement);
    const symbol = present(shift?.querySelector("svg"));

    await expect(new Set(caps(canvasElement).map(middle)).size).toBe(1);
    await expect(middle(symbol)).toBeCloseTo(middle(present(shift)), 0);
  },
};

export const KeysShareOneCap: Story = {
  render: OnACap.render,
  play: async ({ canvasElement }) => {
    const cap = present(canvasElement.querySelector("kbd > span"));

    await expect(keysShown(canvasElement)).toEqual(["Ctrl", "Shift", "P"]);
    await expect(getComputedStyle(cap).borderTopWidth).toBe("1px");
  },
};

export const DecorativeKeysAreOnlyForTheEye: Story = {
  args: { keys: "Escape", decorative: true },
  play: async ({ canvas, canvasElement }) => {
    await expect(keysShown(canvasElement)).toEqual(["Esc"]);
    await expect(keysHiddenFromAssistiveTechnologies(canvasElement)).toBe(true);
    await expect(canvas.queryByText("Escape")).toBeNull();
  },
};
