import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor } from "storybook/test";

import { InRail } from "../shell/rail.ts";
import { ShortcutProvider } from "../shortcut/ShortcutProvider.tsx";
import { onPlatform, openTooltip, settled } from "../testing.ts";
import { CommandPaletteTrigger } from "./CommandPaletteTrigger.tsx";

const meta = {
  title: "Components/Navigation/Command palette trigger",
  component: CommandPaletteTrigger,
  args: { onOpen: fn() },
  beforeEach: onPlatform("windows"),
  decorators: [
    (Story) => (
      <ShortcutProvider>
        <div style={{ width: 248 }}>
          <Story />
        </div>
      </ShortcutProvider>
    ),
  ],
} satisfies Meta<typeof CommandPaletteTrigger>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A row in the sidebar that opens the palette, with its shortcut beside its name. */
export const Playground: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Search" }));
  },
};

/** In the shell's rail, its icon alone, with its name and shortcut in a tooltip beside it. */
export const InARail = {
  name: "In a rail",
  decorators: [
    (Story) => (
      <div style={{ width: 32, minHeight: 64 }}>
        <InRail value>
          <Story />
        </InRail>
      </div>
    ),
  ],
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(canvas.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(openTooltip()).toBeVisible());
    await settled();
  },
} satisfies Story;

/** On Apple's platforms, ⌘K opens it, and Ctrl K is left to text fields. */
export const OnAMac: Story = {
  name: "On a Mac",
  beforeEach: onPlatform("mac"),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Search" }));
  },
};
