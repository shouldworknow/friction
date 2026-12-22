import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef } from "react";
import { expect, fn, screen, waitFor, within } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Dialog } from "../dialog/Dialog.tsx";
import { TextField } from "../field/TextField.tsx";
import { Inline, Stack } from "../layout/Layout.tsx";
import { keysShown, onPlatform, settled } from "../testing.ts";
import { ShortcutProvider, useShortcut, useShortcuts } from "./ShortcutProvider.tsx";

const searched = fn();

// A page with a shortcut of each kind, a field to type in and a dialog.
function Page() {
  const filter = useRef<HTMLDivElement>(null);
  const { showAll } = useShortcuts();
  useShortcut("Mod+K", searched, { label: "Search" });
  useShortcut("/", () => filter.current?.querySelector("input")?.focus(), {
    label: "Filter Findings",
  });
  return (
    <Stack gap={4}>
      <div ref={filter}>
        <TextField label="Filter" />
      </div>
      <div role="listbox" aria-label="Findings" tabIndex={0} />
      <Inline gap={2}>
        <Button onClick={showAll}>Keyboard shortcuts</Button>
        <Dialog.Root>
          <Dialog.Trigger>Rename</Dialog.Trigger>
          <Dialog.Popup title="Rename the Investigation">
            <TextField label="Name" />
            <Dialog.Actions>
              <Dialog.Close>Cancel</Dialog.Close>
            </Dialog.Actions>
          </Dialog.Popup>
        </Dialog.Root>
      </Inline>
    </Stack>
  );
}

const meta = {
  title: "Components/Keyboard shortcuts",
  component: ShortcutProvider,
  tags: ["draft"],
  args: { children: <Page /> },
  beforeEach: onPlatform("windows"),
} satisfies Meta<typeof ShortcutProvider>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/**
 * Shortcuts work from anywhere on the page. One with a modifier, such as
 * Ctrl K, works in a field too; one of a single character, such as /, is left
 * to what a person types, there and in a list that finds its items by their
 * first letters.
 */
export const Pressed: Story = {
  play: async ({ canvas, userEvent }) => {
    searched.mockClear();
    await userEvent.click(
      canvas.getByRole("button", { name: "Keyboard shortcuts" }).parentElement!,
    );
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(searched).toHaveBeenCalledOnce();

    const filter = canvas.getByRole("textbox", { name: "Filter" });
    await userEvent.keyboard("/");
    await expect(filter).toHaveFocus();
    await userEvent.keyboard("/run");
    await expect(filter).toHaveValue("/run");
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(searched).toHaveBeenCalledTimes(2);

    const list = canvas.getByRole("listbox", { name: "Findings" });
    list.focus();
    await userEvent.keyboard("/?");
    await expect(list).toHaveFocus();
    await expect(screen.queryByRole("dialog")).toBeNull();
  },
};

/**
 * ? lists every shortcut on the page, as does any control that offers to,
 * such as a help link. Single-key shortcuts can be turned off there, for
 * people who press them by accident, such as with speech input.
 */
export const Listed: Story = {
  play: async ({ canvas, userEvent }) => {
    searched.mockClear();
    await userEvent.click(
      canvas.getByRole("button", { name: "Keyboard shortcuts" }).parentElement!,
    );
    await userEvent.keyboard("?");
    const shortcuts = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await settled();
    const listed = within(shortcuts)
      .getAllByRole("term")
      .map((term) => [term.textContent, keysShown(term.nextElementSibling!)]);
    await expect(listed).toEqual([
      ["Search", ["Ctrl", "K"]],
      ["Filter Findings", ["/"]],
      ["Keyboard shortcuts", ["?"]],
    ]);
    // Spoken in words, for assistive technologies.
    await expect(within(shortcuts).getByText("Control K")).toBeInTheDocument();

    const single = within(shortcuts).getByRole("switch", { name: "Single-key shortcuts" });
    await expect(single).toBeChecked();
    await userEvent.click(single);
    await expect(single).not.toBeChecked();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // Off, single keys are left alone, and shortcuts with a modifier still work.
    await userEvent.keyboard("/?");
    await expect(canvas.getByRole("textbox", { name: "Filter" })).not.toHaveFocus();
    await expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(searched).toHaveBeenCalledOnce();
    // And the list still opens from the page.
    await userEvent.click(canvas.getByRole("button", { name: "Keyboard shortcuts" }));
    await expect(
      await screen.findByRole("switch", { name: "Single-key shortcuts" }),
    ).not.toBeChecked();
  },
};

/** A dialog keeps the page's shortcuts out of its task until it closes. */
export const WithinADialog: Story = {
  name: "Within a dialog",
  play: async ({ canvas, userEvent }) => {
    searched.mockClear();
    await userEvent.click(canvas.getByRole("button", { name: "Rename" }));
    const dialog = await screen.findByRole("dialog", { name: "Rename the Investigation" });
    await settled();
    await userEvent.click(within(dialog).getByRole("heading"));
    await userEvent.keyboard("{Control>}k{/Control}?");
    // Also where focus falls to the page, such as after a click on the dialog's text.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await expect(document.body).toHaveFocus();
    await userEvent.keyboard("{Control>}k{/Control}?");
    await expect(searched).not.toHaveBeenCalled();
    await expect(screen.getAllByRole("dialog")).toHaveLength(1);
  },
};
