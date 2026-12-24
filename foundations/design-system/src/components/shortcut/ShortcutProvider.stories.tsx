import type { Meta, StoryObj } from "@storybook/react-vite";
import { screen, within } from "storybook/test";

import { onPlatform, settled } from "../testing.ts";
import { ShortcutProvider } from "./ShortcutProvider.tsx";
import { Page } from "./testing.tsx";

const meta = {
  title: "Components/Overlays/Keyboard shortcuts",
  component: ShortcutProvider,
  args: { children: <Page /> },
  beforeEach: onPlatform("windows"),
} satisfies Meta<typeof ShortcutProvider>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A page with a shortcut of each kind, a field to type in and dialogs. */
export const Playground: Story = {};

/**
 * Shortcuts work from anywhere on the page, in a field too, as each holds
 * Ctrl, or ⌘ on a Mac. A stray single key does nothing.
 */
export const Pressed: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.keyboard("{Shift>}{Control>}f{/Control}{/Shift}");
    await userEvent.keyboard("/run");
    canvas.getByRole("textbox", { name: "Filter" }).blur();
  },
};

/**
 * Ctrl / lists the shortcuts, as does any control that offers to, such as
 * help: those on this page, then those that work everywhere, such as
 * search's.
 */
export const Listed: Story = {
  play: async ({ userEvent }) => {
    await userEvent.keyboard("{Control>}/{/Control}");
    await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await settled();
  },
};

/**
 * A dialog keeps the page's shortcuts out of its task until it closes, and
 * keeps the browser from taking them meanwhile. Its own shortcuts work.
 */
export const WithinADialog: Story = {
  name: "Within a dialog",
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Rename" }));
    const dialog = await screen.findByRole("dialog", { name: "Rename the investigation" });
    await settled();
    const name = within(dialog).getByRole("textbox", { name: "Name" });
    await userEvent.type(name, "?");
    name.blur();
  },
};

/** A decision over the page, such as deleting something, pauses its shortcuts too. */
export const WithinAConfirmation: Story = {
  name: "Within a confirmation",
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Delete" }));
    await screen.findByRole("alertdialog", { name: "Delete this investigation?" });
    await settled();
  },
};
