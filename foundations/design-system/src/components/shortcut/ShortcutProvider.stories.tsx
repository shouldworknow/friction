import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { expect, fn, screen, spyOn, waitFor, within } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Confirmation } from "../dialog/Confirmation.tsx";
import { Dialog } from "../dialog/Dialog.tsx";
import { TextField } from "../field/TextField.tsx";
import { JsonTree } from "../json/JsonTree.tsx";
import { Inline, Stack } from "../layout/Layout.tsx";
import { Table } from "../table/Table.tsx";
import { keysShown, onPlatform, settled } from "../testing.ts";
import { ShortcutProvider, useShortcut, useShortcuts } from "./ShortcutProvider.tsx";

const searched = fn();
const renamed = fn();

// A dialog's own shortcut, which works while the page's pause.
function Rename() {
  useShortcut("Mod+Enter", renamed, { label: "Rename" });
  return <TextField label="Name" />;
}

// A decision, over the page.
function Delete() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Delete</Button>
      <Confirmation
        open={open}
        onOpenChange={setOpen}
        title="Delete this investigation?"
        description="Its findings and runs go with it."
        confirm="Delete"
        onConfirm={() => setOpen(false)}
        tone="destructive"
      />
    </>
  );
}

// A page with a shortcut of each kind, a field to type in and dialogs.
function Page() {
  const filter = useRef<HTMLDivElement>(null);
  const { showAll } = useShortcuts();
  useShortcut("Mod+K", searched, { label: "Search" });
  useShortcut("/", () => filter.current?.querySelector("input")?.focus(), {
    label: "Filter findings",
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
          <Dialog.Popup title="Rename the investigation">
            <Rename />
            <Dialog.Actions>
              <Dialog.Close>Cancel</Dialog.Close>
            </Dialog.Actions>
          </Dialog.Popup>
        </Dialog.Root>
        <Delete />
      </Inline>
    </Stack>
  );
}

const meta = {
  title: "Components/Overlays/Keyboard shortcuts",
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

// Presses Ctrl K where focus is, and says whether the browser's own use of it was prevented.
function controlK(): boolean {
  const event = new KeyboardEvent("keydown", {
    key: "k",
    code: "KeyK",
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  (document.activeElement ?? document.body).dispatchEvent(event);
  return event.defaultPrevented;
}

/**
 * ? or Ctrl / lists every shortcut on the page, as does any control that
 * offers to, such as a help link. Single-key shortcuts can be turned off
 * there, for people who press them by accident, such as with speech input.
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
    // Focus starts on the list, not on the switch a stray Space would turn.
    await expect(shortcuts).toHaveFocus();
    const listed = within(shortcuts)
      .getAllByRole("term")
      .map((term) => [term.textContent, keysShown(term.nextElementSibling!)]);
    await expect(listed).toEqual([
      ["Search", ["Ctrl", "K"]],
      ["Filter findings", ["/"]],
      ["Keyboard shortcuts", ["?", "Ctrl", "/"]],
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
    // Ctrl / still opens the list, to turn them back on.
    await userEvent.keyboard("{Control>}/{/Control}");
    await expect(
      await screen.findByRole("switch", { name: "Single-key shortcuts" }),
    ).not.toBeChecked();
  },
};

/**
 * A dialog keeps the page's shortcuts out of its task until it closes, and
 * keeps the browser from taking them meanwhile. Its own shortcuts work.
 */
export const WithinADialog: Story = {
  name: "Within a dialog",
  play: async ({ canvas, userEvent }) => {
    searched.mockClear();
    renamed.mockClear();
    await userEvent.click(canvas.getByRole("button", { name: "Rename" }));
    const dialog = await screen.findByRole("dialog", { name: "Rename the investigation" });
    await settled();
    const name = within(dialog).getByRole("textbox", { name: "Name" });
    await expect(name).toHaveFocus();
    await expect(controlK()).toBe(true);
    await userEvent.keyboard("?");
    await expect(name).toHaveValue("?");
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    await expect(renamed).toHaveBeenCalledOnce();

    // Also where focus falls to the page, such as after a click on the dialog's text.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await expect(document.body).toHaveFocus();
    await expect(controlK()).toBe(true);
    await userEvent.keyboard("?");
    await expect(searched).not.toHaveBeenCalled();
    await expect(screen.getAllByRole("dialog")).toHaveLength(1);
  },
};

/** A decision over the page, such as deleting something, pauses its shortcuts too. */
export const WithinAConfirmation: Story = {
  name: "Within a confirmation",
  play: async ({ canvas, userEvent }) => {
    searched.mockClear();
    await userEvent.click(canvas.getByRole("button", { name: "Delete" }));
    await screen.findByRole("alertdialog", { name: "Delete this investigation?" });
    await settled();
    await userEvent.keyboard("{Control>}k{/Control}?");
    await expect(searched).not.toHaveBeenCalled();
    await expect(screen.queryByRole("dialog")).toBeNull();
  },
};

const changed = fn();

/** A person's choice of single keys, kept elsewhere, such as in their settings. */
export const KeptChoice: Story = {
  name: "Kept choice",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { characterKeys: false, onCharacterKeysChange: changed },
  play: async ({ canvas, userEvent }) => {
    changed.mockClear();
    await userEvent.click(
      canvas.getByRole("button", { name: "Keyboard shortcuts" }).parentElement!,
    );
    await userEvent.keyboard("?");
    await expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.keyboard("{Control>}/{/Control}");
    const single = await screen.findByRole("switch", { name: "Single-key shortcuts" });
    await expect(single).not.toBeChecked();
    await userEvent.click(single);
    await expect(changed).toHaveBeenCalledExactlyOnceWith(true);
  },
};

// Search again, on the same keys.
function Clash() {
  useShortcut("Mod+k", () => undefined, { label: "Search runs" });
  return null;
}

/** The same keys for two shortcuts at once is a mistake, and is reported. */
export const Clashing: Story = {
  tags: ["!dev", "!autodocs"],
  args: {
    children: (
      <>
        <Page />
        <Clash />
      </>
    ),
  },
  beforeEach: () => {
    const reported = spyOn(console, "error").mockImplementation(() => undefined);
    return () => reported.mockRestore();
  },
  play: async () => {
    await expect(console.error).toHaveBeenCalledWith(
      '"Mod+k" is already the shortcut for "Search".',
    );
  },
};

/** On Apple's platforms, ⌘ rather than Ctrl, which is left to text fields. */
export const OnAMac: Story = {
  name: "On a Mac",
  tags: ["!dev", "!autodocs"],
  beforeEach: onPlatform("mac"),
  play: async ({ canvas, userEvent }) => {
    searched.mockClear();
    await userEvent.click(
      canvas.getByRole("button", { name: "Keyboard shortcuts" }).parentElement!,
    );
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(searched).not.toHaveBeenCalled();
    await userEvent.keyboard("{Meta>}k{/Meta}");
    await expect(searched).toHaveBeenCalledOnce();
    await userEvent.keyboard("{Meta>}/{/Meta}");
    const shortcuts = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    const search = within(shortcuts).getByText("Search", { selector: "dt" });
    await expect(keysShown(search.nextElementSibling!)).toEqual(["icon:command", "K"]);
  },
};

/**
 * Below the page's own, the list names the keys of what's on it, such as a
 * table's or a JSON tree's, which work while it has focus.
 */
export const ListedWithWhatsOnThePage: Story = {
  name: "Listed with what's on the page",
  args: {
    children: (
      <Stack gap={4}>
        <Page />
        <Table.Root caption="Runs">
          <Table.Head>
            <Table.Row>
              <Table.SelectAll
                selected="none"
                onSelectedChange={() => undefined}
                label="Select all runs"
              />
              <Table.Header>Run</Table.Header>
            </Table.Row>
          </Table.Head>
          <Table.Body>
            <Table.Row>
              <Table.SelectCell
                selected={false}
                onSelectedChange={() => undefined}
                label="Select run 1"
              />
              <Table.RowHeader>Run 1</Table.RowHeader>
            </Table.Row>
          </Table.Body>
        </Table.Root>
        <JsonTree label="Response" json='{"team": {"name": "Platform"}}' />
      </Stack>
    ),
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Keyboard shortcuts" }));
    const shortcuts = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    const sections = within(shortcuts)
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    await expect(sections).toEqual(["Anywhere", "Tables", "JSON trees"]);
    const tables = within(shortcuts).getByRole("heading", { name: "Tables" }).closest("section")!;
    await expect(
      within(tables)
        .getAllByRole("term")
        .map((term) => [term.textContent, keysShown(term.nextElementSibling!)]),
    ).toEqual([
      ["Next row", ["icon:arrow-down", "J"]],
      ["Previous row", ["icon:arrow-up", "K"]],
      ["Across a row", ["icon:arrow-left", "icon:arrow-right"]],
      ["First or last row", ["Home", "End"]],
      // Then selecting, though its head lists them before the rows mount.
      ["Select a row", ["X", "Space"]],
      ["Select down", ["Shift", "icon:arrow-down", "Shift", "J"]],
      ["Select up", ["Shift", "icon:arrow-up", "Shift", "K"]],
      ["Select every row", ["Ctrl", "A"]],
    ]);
    await settled();
  },
};
