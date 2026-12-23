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

// Ctrl and a key, as a layout reports it: by its letter, and by its place.
const pressWithControl = (key: string, code = "KeyK") =>
  document.dispatchEvent(
    new KeyboardEvent("keydown", { key, code, ctrlKey: true, bubbles: true, cancelable: true }),
  );

const claim = (event: KeyboardEvent) => event.preventDefault();

/**
 * Ctrl K opens the palette by the key's place where the layout has no Latin
 * letters, and leaves other keys, and keys something else claimed, alone.
 */
export const Pressed: Story = {
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  play: async ({ args, canvas, canvasElement, userEvent, step }) => {
    // Within the story, where something can claim a key before the page.
    canvas.getByRole("button", { name: "Search" }).focus();
    await step("opens by the key's place where the layout has no Latin letters", async () => {
      pressWithControl("л");
      await expect(args.onOpen).toHaveBeenCalledOnce();
      // A Latin layout's own letter there is another key.
      pressWithControl("p");
      await expect(args.onOpen).toHaveBeenCalledOnce();
    });

    await step("leaves other shortcuts alone", async () => {
      // Another modifier, or another platform's, may mean something else.
      await userEvent.keyboard("{Control>}{Shift>}k{/Shift}{/Control}");
      await userEvent.keyboard("{Meta>}k{/Meta}");
      // Something on the page, such as an editor, may have claimed it.
      canvasElement.addEventListener("keydown", claim);
      try {
        await userEvent.keyboard("{Control>}k{/Control}");
      } finally {
        canvasElement.removeEventListener("keydown", claim);
      }
      await expect(args.onOpen).toHaveBeenCalledOnce();
    });
  },
};

/** On Apple's platforms, ⌘K opens it, and Ctrl K is left to text fields. */
export const OnAMac: Story = {
  name: "On a Mac",
  beforeEach: onPlatform("mac"),
  play: async ({ args, canvas, userEvent }) => {
    const search = canvas.getByRole("button", { name: "Search" });
    await expect(search).toHaveAttribute("aria-keyshortcuts", "Meta+K");
    await expect(keysShown(search)).toEqual(["icon:command", "K"]);
    await userEvent.click(search);
    await userEvent.keyboard("{Meta>}k{/Meta}");
    await expect(args.onOpen).toHaveBeenCalledTimes(2);
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(args.onOpen).toHaveBeenCalledTimes(2);
  },
};
