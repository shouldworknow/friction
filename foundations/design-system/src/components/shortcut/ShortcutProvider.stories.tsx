import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { expect, fn, screen, within } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Confirmation } from "../dialog/Confirmation.tsx";
import { Dialog } from "../dialog/Dialog.tsx";
import { TextField } from "../field/TextField.tsx";
import { JsonTree } from "../json/JsonTree.tsx";
import { parseJson } from "../json/parse.ts";
import { Inline, Stack } from "../layout/Layout.tsx";
import { Table } from "../table/Table.tsx";
import { keysShown, onPlatform, settled, present } from "../testing.ts";
import { ShortcutProvider } from "./ShortcutProvider.tsx";
import { ShortcutsEverywhere, useShortcut, useShortcuts } from "./shortcuts.tsx";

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
      />
    </>
  );
}

// Search, from every page, as from the shell's sidebar.
function Search() {
  useShortcut("Mod+K", searched, { label: "Search" });
  return null;
}

// A page with a shortcut of each kind, a field to type in and dialogs.
function Page() {
  const filter = useRef<HTMLDivElement>(null);
  const { showAll } = useShortcuts();
  useShortcut("Shift+Mod+F", () => filter.current?.querySelector("input")?.focus(), {
    label: "Filter findings",
  });
  return (
    <Stack gap={4}>
      <ShortcutsEverywhere>
        <Search />
      </ShortcutsEverywhere>
      <div ref={filter}>
        <TextField label="Filter" />
      </div>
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
  args: { children: <Page /> },
  beforeEach: onPlatform("windows"),
} satisfies Meta<typeof ShortcutProvider>;

export default meta;
type Story = StoryObj<typeof meta>;

// Clicks the page itself, outside any control, before nothing has been searched.
const startOnThePage = async ({
  canvas,
  userEvent,
}: Pick<Parameters<NonNullable<Story["play"]>>[0], "canvas" | "userEvent">) => {
  searched.mockClear();
  await userEvent.click(
    present(canvas.getByRole("button", { name: "Keyboard shortcuts" }).parentElement),
  );
};

/** A page with a shortcut of each kind, a field to type in and dialogs. */
export const Playground: Story = {};

/**
 * Shortcuts work from anywhere on the page, in a field too, as each holds
 * Ctrl, or ⌘ on a Mac. A stray single key does nothing.
 */
export const Pressed: Story = {
  play: async ({ canvas, userEvent }) => {
    await startOnThePage({ canvas, userEvent });
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(searched).toHaveBeenCalledOnce();

    const filter = canvas.getByRole("textbox", { name: "Filter" });
    await userEvent.keyboard("{Shift>}{Control>}f{/Control}{/Shift}");
    await expect(filter).toHaveFocus();
    await userEvent.keyboard("/run");
    await expect(filter).toHaveValue("/run");
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(searched).toHaveBeenCalledTimes(2);

    filter.blur();
    await userEvent.keyboard("/?k");
    await expect(document.body).toHaveFocus();
    await expect(searched).toHaveBeenCalledTimes(2);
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
 * Ctrl / lists the shortcuts, as does any control that offers to, such as
 * help: those on this page, then those that work everywhere, such as
 * search's.
 */
export const Listed: Story = {
  play: async ({ canvas, userEvent }) => {
    await startOnThePage({ canvas, userEvent });
    await userEvent.keyboard("{Control>}/{/Control}");
    const shortcuts = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await settled();
    // Focus starts at the top, where a person reads from.
    await expect(shortcuts).toHaveFocus();
    const sections = within(shortcuts)
      .getAllByRole("heading", { level: 3 })
      .map((heading) => [
        heading.textContent,
        within(present(heading.closest("section")))
          .getAllByRole("term")
          .map((term) => [term.textContent, keysShown(present(term.nextElementSibling))]),
      ]);
    await expect(sections).toEqual([
      ["On this page", [["Filter findings", ["Ctrl", "Shift", "F"]]]],
      [
        "Everywhere",
        [
          ["Search", ["Ctrl", "K"]],
          ["Keyboard shortcuts", ["Ctrl", "/"]],
        ],
      ],
    ]);
    // Spoken in words, for assistive technologies.
    await expect(within(shortcuts).getByText("Control K")).toBeInTheDocument();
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
    await userEvent.keyboard("{Control>}/{/Control}");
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
    await userEvent.keyboard("{Control>}k/{/Control}");
    await expect(searched).not.toHaveBeenCalled();
    await expect(screen.queryByRole("dialog")).toBeNull();
  },
};

// Search again, on the same keys.
function Clash() {
  useShortcut("Mod+k", () => undefined, { label: "Search runs" });
  return null;
}

// The errors the page reported.
const reported: string[] = [];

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
    reported.length = 0;
    // Caught before the test runner sees it, which would fail the test.
    const catchReport = (event: ErrorEvent) => {
      reported.push(event.error instanceof Error ? event.error.message : event.message);
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("error", catchReport, { capture: true });
    return () => window.removeEventListener("error", catchReport, { capture: true });
  },
  play: async () => {
    await expect(reported).toEqual(['"Mod+k" is already the shortcut for "Search".']);
  },
};

/** On Apple's platforms, ⌘ rather than Ctrl, which is left to text fields. */
export const OnAMac: Story = {
  name: "On a Mac",
  tags: ["!dev", "!autodocs"],
  beforeEach: onPlatform("mac"),
  play: async ({ canvas, userEvent }) => {
    await startOnThePage({ canvas, userEvent });
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(searched).not.toHaveBeenCalled();
    await userEvent.keyboard("{Meta>}k{/Meta}");
    await expect(searched).toHaveBeenCalledOnce();
    await userEvent.keyboard("{Meta>}/{/Meta}");
    const shortcuts = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    const search = within(shortcuts).getByText("Search", { selector: "dt" });
    await expect(keysShown(present(search.nextElementSibling))).toEqual(["icon:command", "K"]);
  },
};

/**
 * Keys that work while something has focus, such as a table's or a JSON
 * tree's arrows, stay out of the list, which a person would otherwise read
 * past to find the page's.
 */
export const WithWhatsOnThePage: Story = {
  name: "With what's on the page",
  tags: ["!dev", "!autodocs"],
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
        <JsonTree label="Response" node={present(parseJson('{"team": {"name": "Platform"}}'))} />
      </Stack>
    ),
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Keyboard shortcuts" }));
    const shortcuts = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(
      within(shortcuts)
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual(["Filter findings", "Search", "Keyboard shortcuts"]);
  },
};
