import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { expect, fn, screen, spyOn, waitFor, within } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Confirmation } from "../dialog/Confirmation.tsx";
import { Dialog } from "../dialog/Dialog.tsx";
import { TextField } from "../field/TextField.tsx";
import { JsonTree } from "../json/JsonTree.tsx";
import { Inline, Stack } from "../layout/Layout.tsx";
import { LinkProvider } from "../link/Link.tsx";
import { Table } from "../table/Table.tsx";
import { keysShown, onPlatform, settled } from "../testing.ts";
import {
  CharacterKeysSwitch,
  ShortcutProvider,
  ShortcutsEverywhere,
  useShortcut,
  useShortcuts,
} from "./ShortcutProvider.tsx";

const searched = fn();
const followed = fn();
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

// Search, from every page, as from the shell's sidebar.
function Search() {
  useShortcut("Mod+K", searched, { label: "Search" });
  return null;
}

// A page with a shortcut of each kind, a field to type in and dialogs.
function Page() {
  const filter = useRef<HTMLDivElement>(null);
  const { showAll } = useShortcuts();
  useShortcut("/", () => filter.current?.querySelector("input")?.focus(), {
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
  subcomponents: { CharacterKeysSwitch },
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
 * ? or Ctrl / lists the shortcuts, as does any control that offers to, such
 * as help: those on this page, then those that work everywhere, such as
 * search's. It says whether single-key shortcuts are on, and links to where
 * a person changes that, such as their settings.
 */
export const Listed: Story = {
  args: { characterKeysHref: "#settings" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Keyboard shortcuts" }).parentElement!,
    );
    await userEvent.keyboard("?");
    const shortcuts = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await settled();
    // Focus starts at the top, where a person reads from.
    await expect(shortcuts).toHaveFocus();
    const sections = within(shortcuts)
      .getAllByRole("heading", { level: 3 })
      .map((heading) => [
        heading.textContent,
        within(heading.closest("section")!)
          .getAllByRole("term")
          .map((term) => [term.textContent, keysShown(term.nextElementSibling!)]),
      ]);
    await expect(sections).toEqual([
      ["On this page", [["Filter findings", ["/"]]]],
      [
        "Everywhere",
        [
          ["Search", ["Ctrl", "K"]],
          ["Keyboard shortcuts", ["?", "Ctrl", "/"]],
        ],
      ],
    ]);
    // Spoken in words, for assistive technologies.
    await expect(within(shortcuts).getByText("Control K")).toBeInTheDocument();
    await expect(shortcuts).toHaveTextContent("Single-key shortcuts are on.");
  },
};

/** Following the link to the setting leaves the list for it. */
export const ToTheSetting: Story = {
  name: "To the setting",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { characterKeysHref: "/settings" },
  decorators: [
    (Story) => (
      <LinkProvider navigate={followed}>
        <Story />
      </LinkProvider>
    ),
  ],
  play: async ({ canvas, userEvent }) => {
    followed.mockClear();
    await userEvent.click(canvas.getByRole("button", { name: "Keyboard shortcuts" }));
    const shortcuts = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await userEvent.click(within(shortcuts).getByRole("link", { name: "Change in settings" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(followed).toHaveBeenCalledExactlyOnceWith("/settings");
  },
};

// A page and a person's settings, where single keys are turned on or off.
const withSettings = (
  <Stack gap={4}>
    <Page />
    <CharacterKeysSwitch />
  </Stack>
);

/**
 * A person can turn single-key shortcuts off, such as in their settings, if
 * they press them by accident, such as with speech input. Those with Ctrl
 * still work, and Ctrl / still lists them.
 */
export const TurnedOff: Story = {
  name: "Turned off",
  args: { children: withSettings },
  play: async ({ canvas, userEvent }) => {
    searched.mockClear();
    const single = canvas.getByRole("switch", { name: "Single-key shortcuts" });
    await expect(single).toBeChecked();
    await userEvent.click(single);
    await expect(single).not.toBeChecked();

    await userEvent.click(
      canvas.getByRole("button", { name: "Keyboard shortcuts" }).parentElement!,
    );
    await userEvent.keyboard("/?");
    await expect(canvas.getByRole("textbox", { name: "Filter" })).not.toHaveFocus();
    await expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(searched).toHaveBeenCalledOnce();
    await userEvent.keyboard("{Control>}/{/Control}");
    const shortcuts = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(shortcuts).toHaveTextContent("Single-key shortcuts are off.");
    // Single keys show muted, and are said to be off; the rest stay as they are.
    const capOf = (label: string) =>
      within(shortcuts)
        .getByText(label, { selector: "dt" })
        .nextElementSibling!.querySelector("kbd")!;
    await expect(
      Number(getComputedStyle(capOf("Filter findings").firstElementChild!).opacity),
    ).toBeLessThan(1);
    await expect(capOf("Filter findings")).toHaveTextContent(/, off$/u);
    await expect(getComputedStyle(capOf("Search").firstElementChild!).opacity).toBe("1");
    // Without a link to the setting, the list only says so.
    await expect(within(shortcuts).queryByRole("link")).toBeNull();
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
  args: { children: withSettings, characterKeys: false, onCharacterKeysChange: changed },
  play: async ({ canvas, userEvent }) => {
    changed.mockClear();
    await userEvent.click(
      canvas.getByRole("button", { name: "Keyboard shortcuts" }).parentElement!,
    );
    await userEvent.keyboard("?");
    await expect(screen.queryByRole("dialog")).toBeNull();
    const single = canvas.getByRole("switch", { name: "Single-key shortcuts" });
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
 * Keys that work while something has focus, such as a table's or a JSON
 * tree's arrows, stay out of the list, which a person would otherwise read
 * past to find the page's.
 */
export const WithWhatsOnThePage: Story = {
  name: "With what's on the page",
  // Tests behaviour only: off the sidebar and docs page, still tested.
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
        <JsonTree label="Response" json='{"team": {"name": "Platform"}}' />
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
