import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor } from "storybook/test";

import { InRail } from "../shell/rail.ts";
import { ShortcutProvider } from "../shortcut/ShortcutProvider.tsx";
import { keysShown, onPlatform, settled } from "../testing.ts";
import { CommandPaletteTrigger } from "./CommandPaletteTrigger.tsx";

const meta = {
  title: "Components/Navigation/Command palette trigger",
  component: CommandPaletteTrigger,
  tags: ["draft"],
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
  play: async ({ args, canvas, userEvent }) => {
    const search = canvas.getByRole("button", { name: "Search" });
    await expect(search).toHaveAttribute("aria-keyshortcuts", "Control+K");
    await expect(keysShown(search)).toEqual(["Ctrl", "K"]);
    await userEvent.click(search);
    await expect(args.onOpen).toHaveBeenCalledOnce();
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(args.onOpen).toHaveBeenCalledTimes(2);
  },
};

// Beside the rail, outside the story, for the eye alone.
const tooltip = () => document.querySelector("[class*=tooltip__popup]");

/** In the shell's rail, its icon alone, with its name and shortcut in a tooltip beside it. */
export const InARail: Story = {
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
    const search = canvas.getByRole("button", { name: "Search" });
    await userEvent.hover(search);
    await waitFor(() => expect(tooltip()).toHaveTextContent("Search"));
    await expect(keysShown(tooltip()!)).toEqual(["Ctrl", "K"]);
    await expect(tooltip()!.getBoundingClientRect().left).toBeGreaterThan(
      search.getBoundingClientRect().right,
    );
    await settled();
  },
};
